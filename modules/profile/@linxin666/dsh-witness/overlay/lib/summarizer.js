/**
 * @linxin666/dsh-witness — LLM 辅助摘要器（滚动摘要层 L1 的生成器）。
 *
 * System Context 策略的核心：老活动不逐字保留，而是周期性合并进一份结构化
 * "滚动摘要"（digest）。摘要自身也有预算上限，超限时做层级再压缩
 * （旧摘要 + 新批次 → 新摘要，信息密度递增、体量有界）。
 *
 * 所有 LLM 调用走 ctx.llm.stream（与宿主同一路由体系），一次性装配，
 * 无工具循环 —— 摘要生成是纯文本任务。
 */

import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm'
import { deepFreeze } from '@deepseek-ai/dsh-util-values'
import { estimateTokens } from './budget.js'
import { createStallGuard } from './stall-guard.js'

/** 滚动摘要的结构骨架（中文，面向项目观察场景）。 */
export const DIGEST_SKELETON = Object.freeze([
  '## 用户目标',
  '## 已完成的工作',
  '## 关键决定与理由',
  '## 文件足迹（创建/修改/讨论过的文件）',
  '## 未完成事项与风险',
].join('\n'))

/**
 * 生成"合并一批新时间线条目到既有摘要"的用户提示词。
 * @param {string} existingDigest 可空字符串 = 尚无摘要。
 * @param {string} batchText 本批次的渲染文本。
 */
export function buildDigestMergePrompt(existingDigest, batchText) {
  return [
    existingDigest.trim() === ''
      ? '以下是一个开发会话日志的一批片段。请把它压缩成滚动摘要。'
      : '以下是当前的滚动摘要，以及之后新增的一批会话片段。请把新信息合并进摘要。',
    '',
    '要求：',
    '- 输出直接就是摘要正文，使用且仅使用以下小节结构：',
    DIGEST_SKELETON,
    '- 只保留对理解"项目开发现状"有意义的事实：目标、结论、决定、文件路径、错误教训。',
    '- 丢弃寒暄、重复尝试、过长的命令输出原文（可概括为一句话）。',
    '- 新旧信息冲突时以新的为准；无法判断时保留两者并标注矛盾。',
    '- 不要编造未出现的信息；不确定的内容写"未知"。',
    existingDigest.trim() === '' ? '' : `\n=== 当前滚动摘要 ===\n${existingDigest}`,
    `\n=== 新增会话片段 ===\n${batchText}`,
  ].filter((section) => section !== '').join('\n')
}

/**
 * 摘要自身的再压缩提示词（digest 超预算时）。
 * @param {string} digest 超限摘要全文。
 * @param {number} keepTokens 目标 token 数（估算）。
 */
export function buildDigestRecompressPrompt(digest, keepTokens) {
  return [
    '下面的滚动摘要过长，请把它再压缩一次，保留最高价值的信息，',
    `目标长度约 ${keepTokens} tokens（中文按字符≈token 估）。`,
    '保持同样的小节结构；优先舍弃：文件足迹中的旧路径、已完成工作的细节步骤、已被推翻的方案。',
    '',
    digest,
  ].join('\n')
}

/**
 * 执行一次无工具的单发 LLM 调用并取回全部文本。
 * @param {import('@deepseek-ai/cordis').Context} ctx 宿主 context（需已注入 llm）。
 * @param {{ provider: string, model: string }} route 模型路由。
 * @param {string} system 系统提示。
 * @param {string} userText 用户提示。
 * @param {{ maxTokens?: number, signal?: AbortSignal }} [options]
 * @returns {Promise<string>}
 */
export async function completeOnce(ctx, route, system, userText, options = {}) {
  const message = createUserMessage({
    content: [{ type: 'text', text: userText }],
    source: { kind: 'plugin', plugin: '@linxin666/dsh-witness' },
  })
  const assembler = new BlockAssembler()
  // 与回答链路同一语义：停滞看门狗而非整体时长上限，慢思考不被误杀。
  const stall = createStallGuard({
    timeoutMs: options.idleTimeoutMs ?? 15_000,
    parentSignal: options.signal,
    reasonMessage: `stream stalled：${Math.round((options.idleTimeoutMs ?? 15_000) / 1_000)} 秒内未收到任何流式反馈`,
  })
  const stream = ctx.llm.stream(deepFreeze({
    provider: route.provider,
    model: route.model,
    system,
    messages: [message],
    maxTokens: options.maxTokens ?? 2_000,
    signal: stall.signal,
    purpose: 'compaction',
  }))
  try {
    for await (const chunk of stream) {
      stall.kick()
      assembler.push(chunk)
    }
  } finally {
    stall.dispose()
  }
  const finish = assembler.finish
  // 摘要是有损压缩产物：被 token 上限截断的摘要依旧可用 —— 返回已有文本，
  // 不视为失败（否则一次普通的"摘要写太长"就会炸掉整条回答链路）。
  if (finish.kind === 'max-tokens') {
    return textOf(assembler)
  }
  if (finish.kind !== 'stop') {
    const reason = finish.kind === 'error' || finish.kind === 'aborted'
      ? finish.failure?.message ?? finish.kind
      : finish.kind
    throw new Error(`witness summarizer LLM call did not stop cleanly: ${reason}`)
  }
  return textOf(assembler)
}

/** 从装配结果提取可见文本（忽略 reasoning 等非文本块）。 */
function textOf(assembler) {
  return assembler.blocks()
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
}

// ------------------------------------------------------------ 瞬态失败与重试

/**
 * 判断一次摘要调用失败是否值得重试。
 *
 * 只有上游/网络类瞬态错误才重试（503、upstream、连接失败、停滞看门狗等）；
 * 用户取消（外层 signal 已中止）绝不重试。归档是后台任务，几秒退避换一次
 * 成功合并，远比"直接降级裁剪丢信息"划算。
 *
 * @param {unknown} error completeOnce 抛出的错误。
 * @param {AbortSignal} [signal] 外层取消信号。
 * @returns {boolean}
 */
export function isTransientSummarizerError(error, signal = undefined) {
  if (signal?.aborted) return false
  const message = String(error?.message ?? error ?? '')
  // completeOnce 的失败文案固定为 "witness summarizer LLM call did not stop cleanly: <reason>"，
  // reason 覆盖上游各家写法：503/502/504、unavailable、provider/upstream、ECONN*、超时、停滞。
  return /provider|upstream|\b50[2349]\b|unavailable|econn|socket|timed?[\s-]?out|stream stalled|request was aborted/i.test(message)
}

/** 可被外层信号打断的退避睡眠。 */
function sleepWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'))
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new Error('aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 带指数退避的 completeOnce：瞬态失败按 base*2^attempt 退避后重试。
 *
 * @param {Parameters<typeof completeOnce>} args 前五个参数与 completeOnce 一致。
 * @param {{ maxTokens?: number, signal?: AbortSignal, idleTimeoutMs?: number,
 *           retries?: number, retryBaseDelayMs?: number }} [options]
 *        retries 默认 2（共 3 次尝试）；retryBaseDelayMs 默认 1500，测试可传 1。
 * @returns {Promise<string>}
 */
export async function completeOnceWithRetry(ctx, route, system, userText, options = {}) {
  const retries = Math.max(0, Number(options.retries ?? 2))
  const baseDelay = Math.max(1, Number(options.retryBaseDelayMs ?? 1_500))
  let lastError
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) {
      const jitter = Math.floor(Math.random() * 250)
      await sleepWithSignal(baseDelay * 2 ** (attempt - 1) + jitter, options.signal)
    }
    try {
      return await completeOnce(ctx, route, system, userText, options)
    } catch (error) {
      lastError = error
      if (attempt === retries || !isTransientSummarizerError(error, options.signal)) throw error
      console.warn(`[dsh-witness] summarizer transient failure (attempt ${attempt + 1}/${retries + 1}), retrying: ${error?.message ?? error}`)
    }
  }
  throw lastError
}

// ------------------------------------------------------------ 提取式降级摘要

/**
 * 不经 LLM 的提取式摘要：LLM 归档彻底失败时保住关键事实的第一行。
 *
 * 每条压成 `[#seq·kind] 首行(≤160 字符)`，按预算贪心截断；即使预算耗尽，
 * 也无条件保留最新一条（最近上下文对"现状"问题最关键）。
 *
 * @param {readonly { seq: number, time: number, kind: string, text: string }[]} entries
 *        被裁剪掉的时间线条目（旧→新）。
 * @param {number} maxTokens 输出预算（估算 token）。
 * @returns {string} 空数组返回空串。
 */
export function buildExtractiveDigest(entries, maxTokens) {
  if (!Array.isArray(entries) || entries.length === 0) return ''
  const budget = Math.max(50, Number(maxTokens) || 400)
  const lineOf = (entry) => `[#${entry.seq}·${entry.kind}] ${String(entry.text ?? '').split('\n', 1)[0].slice(0, 160)}`

  // 两段式：先按预算贪心装前面的条目，再无条件保证最新一条在场
  //（预算耗尽时逐行淘汰最老的；连单行都超预算时截断该行本身）。
  const last = entries[entries.length - 1]
  const lines = []
  let used = 0
  for (const entry of entries.slice(0, -1)) {
    const line = lineOf(entry)
    const cost = estimateTokens(line) + 1
    if (used + cost > budget) break
    lines.push(line)
    used += cost
  }

  let lastLine = lineOf(last)
  let lastCost = estimateTokens(lastLine) + 1
  while (lines.length > 0 && used + lastCost > budget) {
    used -= estimateTokens(lines[0]) + 1
    lines.shift()
  }
  if (used + lastCost > budget) {
    lastLine = lastLine.slice(0, Math.max(10, budget - 5))
    lastCost = estimateTokens(lastLine) + 1
  }
  lines.push(lastLine)
  return lines.join('\n')
}


/**
 * 把一批时间线条目合并进滚动摘要（必要时对摘要本身做层级再压缩）。
 *
 * @param {object} args
 * @param {import('@deepseek-ai/cordis').Context} args.ctx
 * @param {{ provider: string, model: string }} args.route
 * @param {string} args.existingDigest 当前摘要（可为空串）。
 * @param {readonly import('./budget.js').TimelineEntry[]} args.batch 待合并的时间线批次（旧→新）。
 * @param {(entries: readonly import('./budget.js').TimelineEntry[]) => Promise<string>} args.renderBatch
 *        由调用方提供的批次渲染函数（复用 timeline 渲染与落盘钩子）。
 * @param {number} args.digestBudgetTokens 摘要层预算。
 * @param {AbortSignal} [args.signal]
 * @param {number} [args.idleTimeoutMs] 流式停滞判死窗口（毫秒）。
 * @returns {Promise<{ digest: string, recompressed: boolean }>}
 */
export async function mergeDigest(args) {
  const batchText = await args.renderBatch(args.batch)
  if (batchText.trim() === '') return { digest: args.existingDigest, recompressed: false }

  const merged = await completeOnceWithRetry(
    args.ctx,
    args.route,
    DIGEST_SYSTEM,
    buildDigestMergePrompt(args.existingDigest, batchText),
    { maxTokens: Math.min(4_000, Math.max(800, args.digestBudgetTokens * 2)), signal: args.signal, idleTimeoutMs: args.idleTimeoutMs, retries: args.summarizerRetries },
  )
  let digest = merged.trim()
  // 层级再压缩：合并结果仍超预算时压一遍（最多两轮，防抖动）。
  let recompressed = false
  for (let round = 0; round < 2 && estimateTokens(digest) > args.digestBudgetTokens; round += 1) {
    digest = (await completeOnceWithRetry(
      args.ctx,
      args.route,
      DIGEST_SYSTEM,
      buildDigestRecompressPrompt(digest, args.digestBudgetTokens),
      { maxTokens: Math.max(600, args.digestBudgetTokens), signal: args.signal, idleTimeoutMs: args.idleTimeoutMs, retries: args.summarizerRetries },
    )).trim()
    recompressed = true
  }
  return { digest, recompressed }
}

/** 摘要器的系统提示（固定）。 */
export const DIGEST_SYSTEM = [
  '你是开发会话日志的归档员。你的输出会被另一个 AI 作为唯一长期记忆使用。',
  '严格按要求的小节结构输出 Markdown；事实性优先，宁缺毋滥。',
].join('\n')
