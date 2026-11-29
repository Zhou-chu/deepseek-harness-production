/**
 * @linxin666/dsh-witness — 只读 Agent 循环。
 *
 * witness 不复用宿主的 dsh-agent-loop（那是绑定 Session/工具注册表的全功能
 * 循环），而是实现一个极简的"流式调用 → 收集块 → 执行只读工具 → 回填结果"
 * 循环。安全边界：
 *   - 只绑定 buildWitnessTools 产出的清单（无任何写/执行类工具）；
 *   - maxSteps 硬上限，超限强制收敛并告知模型；
 *   - 每一步都检查 AbortSignal（面板取消 / 超时）；
 *   - 工具执行错误作为 isError 结果回填，循环继续而不是崩溃。
 */

import {
  BlockAssembler,
  createAssistantMessage,
  createToolResultMessage,
  createUserMessage,
} from '@deepseek-ai/dsh-llm'
import { deepFreeze } from '@deepseek-ai/dsh-util-values'
import { errorText } from './protocol.js'
import { createStallGuard } from './stall-guard.js'

/** 累加一份 TokenUsage 到目标对象（缺省/非法字段跳过）。 */
function addUsage(target, source) {
  if (source === undefined || source === null) return target
  for (const key of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens']) {
    const value = Number(source[key])
    if (Number.isFinite(value)) target[key] = (target[key] ?? 0) + value
  }
  return target
}

/** 单步流式调用的装配与转发。 */
async function streamStep(ctx, route, options) {
  const assembler = new BlockAssembler()
  /** 本步 usage（provider 未回传时为 undefined）。 */
  let stepUsage
  /** 拼接本步全部可见文本（增量回调已另行推送）。 */
  // 停滞看门狗：连续 idleTimeoutMs 收不到任何分块才中止；
  // 只要还在吐字（含思考增量）就持续续期，绝不截断正常深度思考。
  const stall = createStallGuard({
    timeoutMs: options.idleTimeoutMs ?? 15_000,
    parentSignal: options.signal,
    reasonMessage: `stream stalled：${Math.round((options.idleTimeoutMs ?? 15_000) / 1_000)} 秒内未收到任何流式反馈`,
  })
  const stream = ctx.llm.stream(deepFreeze({
    provider: route.provider,
    model: route.model,
    system: options.system,
    // 关键：传副本。dsh-llm 的 deepFreeze 会深冻结请求对象（含 messages 数组
    // 本身），而外层循环还要向同一数组追加 assistant/tool 消息。
    messages: [...options.messages],
    tools: options.tools,
    maxTokens: options.maxTokens,
    signal: stall.signal,
  }))
  try {
    for await (const chunk of stream) {
      stall.kick()
      if (options.signal?.aborted) break
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        options.onDelta?.(chunk.text)
      }
      // 思考增量实时转发（面板折叠区直播），同时照常进入装配。
      if (chunk.type === 'reasoning-delta' && typeof chunk.text === 'string') {
        options.onReasoning?.(chunk.text)
      }
      if (chunk.type === 'usage') stepUsage = addUsage(stepUsage ?? {}, chunk.usage)
      // reasoning-delta 不进答案正文，但会经 block-end 进入装配。
      assembler.push(chunk)
    }
  } finally {
    stall.dispose()
  }
  return { assembler, usage: stepUsage }
}

/**
 * 运行一轮完整的 witness 回答（可能包含多个工具步骤）。
 *
 * @param {object} args
 * @param {import('@deepseek-ai/cordis').Context} args.ctx 宿主 context（需注入 llm）。
 * @param {{ provider: string, model: string }} args.route 模型路由。
 * @param {string} args.system 组装好的系统提示（System Context 全量）。
 * @param {Array<object>} args.chatMessages 本轮对话消息（createUserMessage 产物，旧→新）。
 *        最后一条必须是当前用户提问。
 * @param {{ schemas: object[], execute: (name: string, args: unknown) => Promise<{ content: object[], isError?: boolean }> }} args.tools
 * @param {(delta: string) => void} [args.onDelta] 文本增量回调（SSE 推送用）。
 * @param {(activity: string) => void} [args.onActivity] 步骤活动提示回调。
 * @param {number} [args.maxSteps] 工具步数上限。
 * @param {number} [args.maxTokens] 单步输出 token 上限。
 * @param {AbortSignal} [args.signal]
 * @returns {Promise<{ answer: string, steps: number, toolCalls: number, usage?: object }>}
 *          usage 为各步 TokenUsage 累计（provider 未回传任何 usage 时为 undefined）。
 */
export async function runWitnessTurn(args) {
  const maxSteps = Math.max(1, Math.floor(args.maxSteps ?? 6))
  /** 循环内传递的消息列表（assistant/tool 消息随步追加）。 */
  const messages = [...args.chatMessages]
  let steps = 0
  let toolCalls = 0
  /** 思考模型兼容性重试只允许一次（防死循环）。 */
  let contextFolded = false
  /** 空正文自动追问也只允许一次（防死循环）。 */
  let emptyBodyRetried = false
  /** 全部步骤的 usage 累计（无任何 provider 回传时保持 undefined）。 */
  let totalUsage
  /** 全部步骤的思考过程（reasoning 块）聚合，供面板折叠展示。 */
  let reasoningAll
  /** LLM 调用计数与总耗时（毫秒）。 */
  let llmCount = 0
  let llmMs = 0
  /** 按工具名聚合的调用耗时：{ [name]: { count, totalMs } }。 */
  const toolStats = {}

  /** 吸收一步的 reasoning 块文本。 */
  const absorbReasoning = (assembler) => {
    const text = extractReasoning(assembler)
    if (text !== '') reasoningAll = reasoningAll === undefined ? text : `${reasoningAll}\n${text}`
  }

  while (true) {
    if (args.signal?.aborted) throw new Error('witness turn cancelled')
    steps += 1
    if (steps > maxSteps) {
      // 预算耗尽：要求模型直接总结收尾，不再给工具。
      const wrapUp = createUserMessage({
        content: [{ type: 'text', text: '[系统] 工具步数已达上限，请立即基于已有信息给出最终回答，不要再次调用工具。' }],
        source: { kind: 'plugin', plugin: '@linxin666/dsh-witness' },
      })
      const wrapUpStartedAt = Date.now()
      const final = await streamStep(args.ctx, args.route, {
        system: args.system,
        messages: [...messages, wrapUp],
        tools: undefined,
        maxTokens: args.maxTokens ?? 2_000,
        idleTimeoutMs: args.idleTimeoutMs,
        signal: args.signal,
        onDelta: args.onDelta,
        onReasoning: args.onReasoning,
      })
      llmCount += 1
      llmMs += Math.max(0, Date.now() - wrapUpStartedAt)
      totalUsage = addUsage(totalUsage ?? {}, final.usage)
      absorbReasoning(final.assembler)
      return { answer: finalizeAnswer(extractText(final.assembler), reasoningAll), steps, toolCalls, usage: normalizeUsage(totalUsage), reasoning: reasoningAll, timings: { llmCount, llmMs, tools: toolStats } }
    }

    args.onActivity?.(`思考中（第 ${steps}/${maxSteps} 步）…`)
    const stepStartedAt = Date.now()
    const step = await streamStep(args.ctx, args.route, {
      system: args.system,
      messages,
      tools: args.tools.schemas,
      maxTokens: args.maxTokens ?? 2_000,
      idleTimeoutMs: args.idleTimeoutMs,
      signal: args.signal,
      onDelta: args.onDelta,
      onReasoning: args.onReasoning,
    })
    llmCount += 1
    llmMs += Math.max(0, Date.now() - stepStartedAt)
    totalUsage = addUsage(totalUsage ?? {}, step.usage)
    absorbReasoning(step.assembler)
    const assembler = step.assembler

    const finish = assembler.finish
    if (finish.kind === 'stop') {
      const visibleText = extractText(assembler)
      // 空正文自动追问（每轮一次）：部分思考型模型（如 ox-alpha-free）会把
      // 全部产出放进推理通道后直接 stop，不给任何正文。追加一条系统追问
      // 要求"把最终答案作为正文输出"，通常一次即可恢复；再失败才走兜底说明。
      if (visibleText.trim() === '' && !emptyBodyRetried) {
        emptyBodyRetried = true
        args.onActivity?.('模型未返回正文，追加系统追问重试…')
        console.warn('[dsh-witness] empty-body stop detected; nudging model once')
        messages.push(createUserMessage({
          content: [{
            type: 'text',
            text: '[系统] 你刚才没有输出任何正文（可能全部进入了思考通道）。请现在直接给出面向用户的最终回答正文；不要再调用工具，不要只输出思考过程。',
          }],
          source: { kind: 'plugin', plugin: '@linxin666/dsh-witness' },
        }))
        continue
      }
      return { answer: finalizeAnswer(visibleText, reasoningAll), steps, toolCalls, usage: normalizeUsage(totalUsage), reasoning: reasoningAll, timings: { llmCount, llmMs, tools: toolStats } }
    }

    if (finish.kind === 'error') {
      const failureMessage = finish.failure?.message ?? finish.kind
      // 思考模型兼容性自愈：部分 OpenAI 兼容网关（如 GLM 系）要求把助手推理
      // 以特定字段名回传，而适配层映射不一致时会 400。把已积累的工具链折叠成
      // 普通用户消息重试一次（绕开"必须回传助手推理"的协议约束）；再失败则如实抛出。
      if (!contextFolded && isReasoningEchoError(failureMessage) && hasToolResultHistory(messages)) {
        contextFolded = true
        // 服务端留痕：自愈不应完全遮蔽提供商侧的兼容性缺陷。
        console.warn('[dsh-witness] reasoning-echo 400 detected; folding tool history once:', failureMessage)
        args.onActivity?.('模型兼容模式：折叠工具链后重试…')
        const folded = foldToolHistory(messages)
        messages.splice(0, messages.length, ...folded)
        continue
      }
      throw new Error(`模型调用失败：${failureMessage}`)
    }

    if (finish.kind === 'tool-calls') {
      const blocks = assembler.blocks()
      const calls = blocks.filter((block) => block.type === 'tool-call')
      if (calls.length === 0) {
        // 适配器报了 tool-calls 却没产出可解析的调用：按普通结束处理。
        return { answer: finalizeAnswer(extractText(assembler), reasoningAll), steps, toolCalls, usage: normalizeUsage(totalUsage), reasoning: reasoningAll, timings: { llmCount, llmMs, tools: toolStats } }
      }
      // 先固化 assistant 消息（含其文本与全部调用块）。
      // 关键：透传 assembler.replayState —— 与主 agent 的 dsh-agent-loop 完全同源。
      // 带上回放信封后，下一次请求走适配层"同模型可信回放"路径，提供商的推理
      // 字段（如 GLM 的 reasoning_text）按原始形态还原，思考模型不再 400。
      const assistant = createAssistantMessage({
        content: blocks,
        source: {
          provider: args.route.provider,
          model: args.route.model,
          ...(assembler.replayState !== undefined ? { replayState: assembler.replayState } : {}),
        },
      })
      messages.push(assistant)
      // 顺序执行每个调用并回填结果。
      for (const call of calls) {
        if (args.signal?.aborted) throw new Error('witness turn cancelled')
        toolCalls += 1
        args.onActivity?.(`使用工具 ${call.name} …`)
        let parsedArgs = {}
        try {
          parsedArgs = call.arguments ? JSON.parse(call.arguments) : {}
        } catch {
          parsedArgs = {} // 参数不是合法 JSON：交给工具层以空参数处理并自然报错。
        }
        let result
        const toolStartedAt = Date.now()
        try {
          result = await args.tools.execute(call.name, parsedArgs)
        } catch (error) {
          result = { content: [{ type: 'text', text: `工具执行异常：${errorText(error)}` }], isError: true }
        }
        // 按工具名聚合耗时（含异常路径——失败调用同样消耗时间）。
        const entry = toolStats[call.name] ?? (toolStats[call.name] = { count: 0, totalMs: 0 })
        entry.count += 1
        entry.totalMs += Math.max(0, Date.now() - toolStartedAt)
        messages.push(createToolResultMessage({
          callId: call.id,
          content: result.content,
          isError: result.isError === true,
        }))
      }
      continue
    }

    if (finish.kind === 'max-tokens') {
      // 输出被截断：把已有文本返回并附说明，避免整轮报废。
      return {
        answer: `${extractText(assembler)}\n\n[输出达到单步 token 上限而截断；可让 witness 继续，或提高配置 answerMaxTokens]`,
        steps,
        toolCalls,
        usage: normalizeUsage(totalUsage),
        reasoning: reasoningAll,
        timings: { llmCount, llmMs, tools: toolStats },
      }
    }
    if (finish.kind === 'aborted') throw new Error('witness turn cancelled')
    // 其他未知终止原因。
    const failureMessage = finish.failure?.message ?? finish.kind
    throw new Error(`模型调用失败：${failureMessage}`)
  }
}

/** 是否为"思考模型要求回传推理内容"一类的提供商 400 错误。 */
function isReasoningEchoError(message) {
  return /reasoning_(text|content)|must be passed back|thinking mode/i.test(String(message ?? ''))
}

/** 消息链里是否已有工具结果（折叠自愈只在真正发生过工具调用时才有意义）。 */
function hasToolResultHistory(messages) {
  return messages.some((m) => Array.isArray(m?.content) && m.content.some((b) => b?.type === 'tool-result'))
}

/**
 * 把 assistant/toolResult 工具链折叠为一条普通用户消息（保留首个用户问题之前的原样消息），
 * 绕开"必须按协议回传助手推理/调用对"的约束。工具产出文本截断到 8000 字符防膨胀。
 * @param {Array<object>} messages 当前循环消息（旧→新）。
 * @returns {Array<object>} 折叠后的新数组。
 */
function foldToolHistory(messages) {
  const kept = []
  const digestParts = []
  let folding = false
  for (const msg of messages) {
    if (!folding && msg.role === 'assistant') folding = true
    if (!folding) {
      kept.push(msg)
      continue
    }
    const blocks = Array.isArray(msg.content) ? msg.content : []
    for (const block of blocks) {
      if (block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
        digestParts.push(block.text.trim())
      }
      if (block.type === 'tool-result' && Array.isArray(block.content)) {
        for (const sub of block.content) {
          if (sub.type === 'text' && typeof sub.text === 'string' && sub.text.trim() !== '') {
            digestParts.push(`[工具结果] ${sub.text.trim()}`)
          }
        }
      }
    }
  }
  if (digestParts.length > 0) {
    const joined = digestParts.join('\n')
    // 截断必须留痕：模型有权知道自己看到的是残缺版，否则可能把不完整当作全部事实。
    const capped = joined.length > 8_000
      ? `${joined.slice(0, 8_000)}\n[系统] …工具产出过长已截断（原始共 ${joined.length} 字符，可用工具重新精确查询）`
      : joined
    kept.push(createUserMessage({
      content: [{
        type: 'text',
        text: `[系统] 因模型兼容性限制，此前的工具调用链已折叠。以下是通过只读工具取得的事实，请直接基于它们回答：\n${capped}`,
      }],
      source: { kind: 'plugin', plugin: '@linxin666/dsh-witness' },
    }))
  }
  return kept
}

/** 空累计对象归一为 undefined，便于调用方判断"provider 未回传"。 */
function normalizeUsage(usage) {
  if (usage === undefined || usage === null) return undefined
  const keys = Object.keys(usage)
  return keys.length > 0 ? usage : undefined
}

/**
 * 正文为空时的兜底说明（绝不返回空气泡）。
 * 常见成因：思考型模型把输出预算全部耗在推理上、或提供商异常返回空文本。
 */
function finalizeAnswer(text, reasoningAll) {
  const trimmed = String(text ?? '').trim()
  if (trimmed !== '') return text
  const cause = reasoningAll !== undefined && reasoningAll !== ''
    ? '输出预算疑似全部被思考过程消耗'
    : '提供商未产出可见文本（异常返回）'
  return `（模型本次未返回正文：${cause}。可调大配置 answerMaxTokens、改用非思考模型，或直接重试）`
}

/**
 * 从装配结果提取可见文本（忽略 reasoning 块）。
 * @param {BlockAssembler} assembler
 */
function extractText(assembler) {
  const text = assembler.blocks()
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim()
  return text
}

/** 提取思考过程（reasoning 块）文本；无则返回空串。 */
function extractReasoning(assembler) {
  return assembler.blocks()
    .filter((block) => block.type === 'reasoning')
    .map((block) => block.text)
    .join('')
    .trim()
}
