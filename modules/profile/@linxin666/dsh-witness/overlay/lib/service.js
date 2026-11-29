/**
 * @linxin666/dsh-witness — Host 端编排服务。
 *
 * 职责：
 *   - 每个主会话一份 witness 状态（时间线窗口 / 滚动摘要 / 对话记录 / 落盘索引），
 *     持久化于 ~/.dsh/witness/state/<sessionId>.json；
 *   - 提问管线：差分摄取 → 预算压缩（自动）→ System Context 装配 → 只读 agent 循环；
 *   - 斜杠命令（仅作用于 witness 自身）：/help /status /compact /clear；
 *   - 任务生命周期与 SSE 广播（面板流式渲染）。
 *
 * 隔离承诺：本服务从不写项目文件、从不写会话日志、从不调用主 agent 的任何
 * 能力；它拥有的唯一磁盘写权限是 ~/.dsh/witness 目录。
 */

import { createUserMessage } from '@deepseek-ai/dsh-llm'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { SessionIngestor, projectHistoryEntry } from './session-ingest.js'
import { SpillStore } from './spill.js'
import { estimateTokens, planBudgets, takeNewestWithinBudget } from './budget.js'
import { renderTimeline, spillPlaceholder } from './timeline.js'
import { mergeDigest, buildExtractiveDigest } from './summarizer.js'
import { buildWitnessTools } from './tools.js'
import { runWitnessTurn } from './agent-loop.js'
import { resolveInside } from './guard.js'
import {
  WITNESS_COMMANDS,
  STREAM_FRAME_KINDS,
  JOB_STATUS,
  parseWitnessCommand,
  errorText,
} from './protocol.js'

/** 状态文件格式版本。 */
const STATE_VERSION = 1
/** 持久化去抖窗口。 */
const SAVE_DEBOUNCE_MS = 400
/** 项目结构快照缓存时长。 */
const TREE_CACHE_MS = 120_000
/** session_history_page 单页渲染的字符硬上限（防模型要过大分页把整本日志塞回上下文）。 */
const MAX_HISTORY_PAGE_CHARS = 24_000

/**
 * @typedef {object} ChatMessage
 * @property {string} id
 * @property {'user'|'witness'} role
 * @property {string} text
 * @property {number} time
 * @property {'text'|'command'|'error'} [kind]
 */

/**
 * @typedef {object} WitnessSessionState
 * @property {number} version
 * @property {string} sessionId
 * @property {string | undefined} cwd
 * @property {number} cursor 已见最大事件 seq。
 * @property {boolean} headKnown 日志开头是否已被完整看过（false 时摘要覆盖不完整）。
 * @property {string} digest 滚动摘要正文。
 * @property {number | null} digestFromSeq 摘要覆盖起点。
 * @property {number | null} digestToSeq 摘要覆盖终点。
 * @property {Array<import('./budget.js').TimelineEntry>} entries 时间线窗口（旧→新）。
 * @property {ChatMessage[]} chat 对话记录。
 * @property {{ counter: number, records: import('./spill.js').SpillRecord[] }} [spillIndex]
 */

/**
 * Witness 宿主服务。
 */
export class WitnessHostService {
  /**
   * @param {object} deps
   * @param {object} deps.sessions 宿主 sessions 服务。
   * @param {object} deps.llm LlmRuntime 服务。
   * @param {{ currentSelection(): { provider: string, model: string } } | undefined} deps.agentDefaultModel
   * @param {(config: unknown) => any} deps.getConfig 读取当前生效配置的函数。
   * @param {string} [deps.dataDir] 数据目录（默认 ~/.dsh/witness；测试注入临时目录）。
   */
  constructor(deps) {
    this.sessions = deps.sessions
    this.llm = deps.llm
    this.agentDefaultModel = deps.agentDefaultModel
    this.getConfig = deps.getConfig
    this.dataDir = deps.dataDir ?? path.join(os.homedir(), '.dsh', 'witness')
    this.stateDir = path.join(this.dataDir, 'state')
    this.ingestor = new SessionIngestor(deps.sessions)
    /** @type {Map<string, WitnessSessionState>} sessionId → state */
    this.states = new Map()
    /** @type {Map<string, SpillStore>} sessionId → spill */
    this.spills = new Map()
    /** @type {Map<string, { id: string, sessionId: string, status: string, abort: AbortController, startedAt: number, timer: NodeJS.Timeout | undefined }>} */
    this.jobs = new Map()
    /** @type {Set<(frame: unknown) => void>} */
    this.subscribers = new Set()
    /** @type {Map<string, { root: string, at: number, text: string }>} */
    this.treeCache = new Map()
    /** @type {Map<string, NodeJS.Timeout>} */
    this.saveTimers = new Map()
    this.disposed = false
  }

  // ---------------------------------------------------------------- 状态管理

  /**
   * 取（或初始化）某会话的状态与配套 spill 存储。
   * @param {string} sessionId
   * @param {string | undefined} cwd 最新已知工作区根。
   */
  async ensureState(sessionId, cwd) {
    let state = this.states.get(sessionId)
    if (state === undefined) {
      state = await this.loadState(sessionId)
      this.states.set(sessionId, state)
    }
    if (cwd !== undefined && cwd !== '' && state.cwd !== cwd) state.cwd = cwd
    let spill = this.spills.get(sessionId)
    if (spill === undefined) {
      spill = new SpillStore(this.dataDir)
      spill.restore(state.spillIndex)
      this.spills.set(sessionId, spill)
    }
    return { state, spill }
  }

  /**
   * 从磁盘加载状态（不存在返回初始状态）。
   * @param {string} sessionId
   * @returns {Promise<WitnessSessionState>}
   */
  async loadState(sessionId) {
    const file = path.join(this.stateDir, `${safeFileKey(sessionId)}.json`)
    try {
      const raw = await fsp.readFile(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (parsed?.version === STATE_VERSION && typeof parsed.sessionId === 'string') {
        return {
          version: STATE_VERSION,
          sessionId,
          cwd: typeof parsed.cwd === 'string' ? parsed.cwd : undefined,
          cursor: typeof parsed.cursor === 'number' ? parsed.cursor : 0,
          headKnown: parsed.headKnown === true,
          digest: typeof parsed.digest === 'string' ? parsed.digest : '',
          digestFromSeq: typeof parsed.digestFromSeq === 'number' ? parsed.digestFromSeq : null,
          digestToSeq: typeof parsed.digestToSeq === 'number' ? parsed.digestToSeq : null,
          entries: Array.isArray(parsed.entries) ? parsed.entries : [],
          chat: Array.isArray(parsed.chat) ? parsed.chat : [],
          spillIndex: parsed.spillIndex,
          stats: normalizeStats(parsed.stats),
        }
      }
    } catch {
      // 文件不存在或损坏：全新状态（损坏文件保留在原地以便人工排查？——直接覆盖更简单）。
    }
    return {
      version: STATE_VERSION,
      sessionId,
      cwd: undefined,
      cursor: 0,
      headKnown: false,
      digest: '',
      digestFromSeq: null,
      digestToSeq: null,
      entries: [],
      chat: [],
      spillIndex: undefined,
      stats: initialStats(),
    }
  }

  /**
   * 原子写盘（tmp + rename），带去抖；flush=true 时立即写完再返回。
   * @param {WitnessSessionState} state
   * @param {{ flush?: boolean }} [options]
   */
  saveState(state, options = {}) {
    const key = safeFileKey(state.sessionId)
    const existing = this.saveTimers.get(key)
    if (existing !== undefined) clearTimeout(existing)
    const write = async () => {
      this.saveTimers.delete(key)
      const spill = this.spills.get(state.sessionId)
      if (spill !== undefined) state.spillIndex = spill.toJSON()
      const file = path.join(this.stateDir, `${key}.json`)
      await fsp.mkdir(this.stateDir, { recursive: true })
      const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
      await fsp.writeFile(tmp, JSON.stringify(state), 'utf8')
      await fsp.rename(tmp, file)
    }
    if (options.flush === true || this.disposed) {
      return write().catch((error) => {
        console.error('[dsh-witness] state save failed:', errorText(error))
      })
    }
    const timer = setTimeout(() => { void write() }, SAVE_DEBOUNCE_MS)
    this.saveTimers.set(key, timer)
  }

  // ---------------------------------------------------------------- SSE 广播

  /**
   * 订阅事件帧。返回退订函数。
   * @param {(frame: Record<string, unknown>) => void} listener
   */
  subscribe(listener) {
    this.subscribers.add(listener)
    return () => { this.subscribers.delete(listener) }
  }

  /**
   * 向所有订阅者广播一帧。
   * @param {Record<string, unknown>} frame
   */
  broadcast(frame) {
    // 活动心跳：凡带 jobId 的帧（流式增量/步骤活动/状态）都刷新该任务的 lastActivityAt，
    // 供 activeJobFor() 判定"幽灵运行任务"（上一轮已结束却残留 running 状态）并自愈回收。
    if (typeof frame?.jobId === 'string' && frame.jobId !== '') {
      const job = this.jobs.get(frame.jobId)
      if (job !== undefined) job.lastActivityAt = Date.now()
    }
    for (const listener of [...this.subscribers]) {
      try {
        listener(frame)
      } catch {
        // 单个订阅者异常不影响其他订阅者。
      }
    }
  }

  /**
   * 取该会话"真正仍在运行"的任务，同时自愈回收僵死任务。
   *
   * 幽灵任务成因：任务在异常路径（如终态落盘抛错）下未走到 finishJob，
   * 留下 running 状态，导致后续提问被 busy 锁永久卡死。判据用"活动心跳"而非
   * 任务总时长——活跃的思考/流式会不断刷新 lastActivityAt，绝不会被误杀；
   * 只有彻底无活动（连续 maxJobIdleMs）才视为僵死并回收。
   * @param {string} sessionId
   * @returns {{ id: string } | undefined} 仍在运行的任务；无则 undefined。
   */
  activeJobFor(sessionId) {
    const maxIdleMs = Math.max(30_000, Number(this.getConfig()?.maxJobIdleMs) || 180_000)
    const now = Date.now()
    for (const job of this.jobs.values()) {
      if (job.sessionId !== sessionId) continue
      if (job.status !== JOB_STATUS.running && job.status !== JOB_STATUS.queued) continue
      const idleMs = now - (job.lastActivityAt ?? job.startedAt ?? now)
      if (idleMs > maxIdleMs) {
        try { job.abort?.abort(new Error('stale job reclaimed')) } catch { /* noop */ }
        job.status = JOB_STATUS.failed
        this.jobs.delete(job.id)
        console.warn(`[dsh-witness] reclaimed stale job ${job.id} (idle ${Math.round(idleMs / 1_000)}s)`)
        continue
      }
      return job
    }
    return undefined
  }

  // ---------------------------------------------------------------- 命令与提问

  /**
   * 解析当前生效的模型路由。
   * @returns {{ provider: string, model: string }}
   */
  resolveRoute() {
    const config = this.getConfig()
    if (typeof config?.provider === 'string' && config.provider !== ''
      && typeof config?.model === 'string' && config.model !== '') {
      return { provider: config.provider, model: config.model }
    }
    if (this.agentDefaultModel !== undefined) {
      try {
        const selection = this.agentDefaultModel.currentSelection()
        if (selection?.provider && selection?.model) {
          return { provider: selection.provider, model: selection.model }
        }
      } catch { /* 默认服务不可用时落到错误提示 */ }
    }
    throw new Error('没有可用的模型路由：请在插件设置里配置 provider/model，或在全局设置选择默认模型')
  }

  /**
   * 提问入口（HTTP POST /ask 的处理主体）。
   *
   * @param {{ sessionId: string | undefined, cwd: string | undefined, text: string }} input
   * @returns {Promise<{ ok: true, kind: 'command', message: ChatMessage } | { ok: true, kind: 'job', jobId: string } | { ok: false, error: string, code?: string }>}
   */
  async ask(input) {
    const config = this.getConfig()
    if (config?.enabled === false) {
      return { ok: false, code: 'disabled', error: 'Witness 插件当前已禁用（设置中可重新开启）' }
    }
    const sessionId = input.sessionId
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      return { ok: false, code: 'no-session', error: '请先在主界面选择一个会话，Witness 将观察该会话与其工作区' }
    }
    const text = String(input.text ?? '').trim()
    if (text === '') return { ok: false, code: 'empty', error: '输入为空' }
    const { state, spill } = await this.ensureState(sessionId, input.cwd)

    // ---- 斜杠命令：立即执行，不走 LLM，也不产生任务。
    const command = parseWitnessCommand(text)
    if (command.isCommand) {
      const message = await this.runCommand(state, spill, command.name, command.arg)
      this.saveState(state)
      return { ok: true, kind: 'command', message }
    }

    // ---- 普通提问：每会话同时只允许一个进行中任务（僵死任务自动回收，不永久锁死）。
    const running = this.activeJobFor(sessionId)
    if (running !== undefined) {
      return { ok: false, code: 'busy', error: `上一个问题仍在回答中（任务 ${running.id}）；可等待完成或点击取消` }
    }

    const jobId = `wit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const abort = new AbortController()
    // 不设整体时长上限：思考型模型长时间只吐推理增量是正常行为。
    // 判死交给 agent-loop 内的停滞看门狗（idleTimeoutMs：连续无任何流式分块才中止）。
    this.jobs.set(jobId, { id: jobId, sessionId, status: JOB_STATUS.running, abort, startedAt: Date.now(), lastActivityAt: Date.now() })

    // 用户消息立刻入账并推送，让面板先显示提问。
    const userMessage = makeMessage('user', text)
    state.chat.push(userMessage)
    this.saveState(state)
    this.broadcast({ kind: STREAM_FRAME_KINDS.job, jobId, sessionId, status: JOB_STATUS.running })

    // 面板右下角的模型选择：{provider,model} 覆盖一次请求；缺省走 resolveRoute() 常规解析。
    const override = this.sanitizeModelOverride(input.model)

    // 异步执行；路由方法立即返回，进度经 SSE 推送。
    void this.runJob(jobId, state, spill, text, abort.signal, override)
    return { ok: true, kind: 'job', jobId }
  }

  /**
   * 校验面板下发的模型覆盖；非法形态一律回退 undefined（跟随默认路由）。
   * @param {unknown} value
   * @returns {{ provider: string, model: string } | undefined}
   */
  sanitizeModelOverride(value) {
    if (value === null || typeof value !== 'object') return undefined
    const provider = String(/** @type {any} */ (value).provider ?? '')
    const model = String(/** @type {any} */ (value).model ?? '')
    if (provider.trim() === '' || model.trim() === '') return undefined
    return { provider: provider.trim(), model: model.trim() }
  }

  /**
   * 模型目录（复用通用 llm 配置）：提供商与模型清单 + 全局默认选择。
   * 三个来源合并（并集）：
   *   ① llm.listProviders() —— 适配器注册表（可能带静态模型清单）；
   *   ② llm.listConfigurableProviders() —— 通用配置里的提供商目录（displayName 作展示名）；
   *   ③ 逐家补模型：静态清单 > listModels() > discoverModels(ns,{provider})（主界面
   *      同源；适配器已知该路由时直接作答、不打网络）。
   * 单提供商失败不阻塞整体；整体 8s 上限防 discovery 拖死面板。
   * @returns {Promise<{ ok: boolean, providers?: Array<{ name: string, models: string[], label?: string }>, default?: { provider: string, model: string } | null, error?: string }>}
   */
  async listModelCatalog() {
    const llm = /** @type {any} */ (this.llm)
    if (llm === undefined || typeof llm.listProviders !== 'function') {
      return { ok: false, error: '宿主 llm 服务不可用' }
    }
    try {
      /** @type {Map<string, { name: string, label?: string, staticModels?: string[], models: Set<string> }>} */
      const byKey = new Map()
      const ensure = (key, label) => {
        let entry = byKey.get(key)
        if (entry === undefined) {
          entry = { name: key, models: new Set() }
          byKey.set(key, entry)
        }
        if (typeof label === 'string' && label !== '' && label !== key && entry.label === undefined) entry.label = label
        return entry
      }

      // ① 注册表提供商。
      for (const entry of llm.listProviders()) {
        if (typeof entry === 'string') { ensure(entry); continue }
        const id = String(entry?.id ?? entry?.name ?? '')
        if (id === '') continue
        const item = ensure(id, typeof entry?.name === 'string' ? entry.name : undefined)
        if (Array.isArray(entry?.models)) item.staticModels = entry.models.map(String)
      }
      // ② 可配置提供商目录（通用配置声明，未必已激活）。
      let configurables = []
      if (typeof llm.listConfigurableProviders === 'function') {
        try { configurables = llm.listConfigurableProviders() ?? [] } catch { configurables = [] }
      }
      for (const cp of configurables) {
        const key = String(cp?.provider ?? '')
        if (key !== '') ensure(key, typeof cp?.displayName === 'string' ? cp.displayName : undefined)
      }
      const cpByKey = new Map(configurables.map((cp) => [String(cp?.provider ?? ''), cp]))

      const toIds = (models) => (models ?? [])
        .map((m) => (typeof m === 'string' ? m : String(m?.id ?? m?.name ?? '')))
        .filter((s) => s !== '')

      // ③ 并行补齐每家的模型清单。
      const loadModels = async (item) => {
        if (Array.isArray(item.staticModels) && item.staticModels.length > 0) return [...item.staticModels]
        try {
          const ids = toIds(await llm.listModels(item.name))
          if (ids.length > 0) return ids
        } catch { /* 该家 listModels 失败不拖累其他家 */ }
        const cp = cpByKey.get(item.name)
        if (cp !== undefined && typeof llm.discoverModels === 'function') {
          try {
            return toIds(await llm.discoverModels(cp.settingsNs, { provider: item.name }))
          } catch { /* 同上 */ }
        }
        return []
      }
      const settled = await Promise.race([
        Promise.all([...byKey.values()].map(async (item) => ({ item, models: await loadModels(item) }))),
        new Promise((resolve) => setTimeout(() => resolve([]), 8_000)),
      ])
      if (Array.isArray(settled) && settled.length > 0) {
        for (const { item, models } of settled) {
          for (const id of models) item.models.add(id)
        }
      }

      let def = null
      try {
        const selection = this.agentDefaultModel?.currentSelection?.()
        if (selection?.provider && selection?.model) def = { provider: selection.provider, model: selection.model }
      } catch { /* 默认选择不可用则留空 */ }
      const providers = [...byKey.values()].map((item) => ({
        name: item.name,
        ...(item.label !== undefined ? { label: item.label } : {}),
        models: [...item.models],
      }))
      return { ok: true, providers, default: def }
    } catch (error) {
      return { ok: false, error: errorText(error) }
    }
  }

  /**
   * 执行一次完整的问答任务。
   * @param {string} jobId
   * @param {WitnessSessionState} state
   * @param {SpillStore} spill
   * @param {string} question
   * @param {AbortSignal} signal
   * @param {{ provider: string, model: string } | undefined} [modelOverride] 面板模型选择覆盖
   */
  async runJob(jobId, state, spill, question, signal, modelOverride = undefined) {
    const job = this.jobs.get(jobId)
    const sessionId = state.sessionId
    const startedAt = Date.now()
    /** @type {string} */
    let answer
    /** @type {object | undefined} 各步 TokenUsage 累计（provider 未回传时 undefined）。 */
    let turnUsage
    /** @type {{ provider: string, model: string } | undefined} 实际使用的路由（供遥测记录）。 */
    let turnRoute
    /** 已流式输出的部分文本（失败/取消时保留为可见气泡，不静默丢弃）。 */
    let streamedPartial = ''
    /** 已流式推送的思考过程（失败时随部分内容一起保留）。 */
    let streamedReasoning = ''
    /** @type {string | undefined} 跨步骤聚合的思考过程文本。 */
    let turnReasoning
    /** @type {number | undefined} 工具循环步数（供遥测）。 */
    let turnSteps
    /** @type {number | undefined} 工具调用次数（供遥测）。 */
    let turnToolCalls
    /** @type {{ llmCount: number, llmMs: number, tools?: Record<string, { count: number, totalMs: number }> } | undefined} 计时遥测。 */
    let turnTimings
    try {
      // 覆盖优先：面板选择 → 常规解析（配置 → 全局默认）。
      const route = modelOverride ?? this.resolveRoute()
      turnRoute = route

      // ① 差分摄取最新日志增量。（活动标签带路由：让用户知道此刻在问哪个模型）
      this.broadcast({
        kind: STREAM_FRAME_KINDS.activity,
        jobId,
        sessionId,
        label: `同步最新会话日志…（${route.provider}/${route.model}）`,
      })
      const delta = await this.ingestor.fetchDelta(sessionId, state.cursor, { signal })
      state.entries.push(...delta.entries)
      state.cursor = Math.max(state.cursor, delta.newCursor)
      // 无法回填到开头的超长冷日志：如实标注摘要覆盖不完整。
      if (delta.oldestKnown !== null && delta.oldestKnown > 1 && state.entries.length > 0) {
        state.headKnown = false
      } else if (delta.oldestKnown === 1) {
        state.headKnown = true
      }

      // ② 自动预算压缩（把窗口外的老条目合并进滚动摘要）。
      //    摘要 LLM 失败绝不阻塞回答：先指数退避重试（见 summarizer），
      //    仍失败则降级为"直接裁剪 + 提取式摘要 + 系统说明"，细节仍可回查。
      try {
        await this.compressToFit(state, route, { signal })
      } catch (error) {
        if (signal?.aborted) throw error
        console.error('[dsh-witness] auto-compress failed, degrading to trim:', error)
        const degradeConfig = this.getConfig()
        const degradePlan = planBudgets(degradeConfig)
        const degradeCost = (entry) => estimateTokens(entry.text) + 8
        const { window } = takeNewestWithinBudget(state.entries, degradeCost, degradePlan.window)
        const droppedCount = state.entries.length - window.length
        if (droppedCount > 0) {
          const firstDropped = state.entries[0]
          const lastDropped = state.entries[droppedCount - 1]
          // 提取式兜底：LLM 归档失败也要把关键事实的首行保进滚动摘要层
          //（有界 ≤ digest 预算的一半；下次成功合并时会被 LLM 再压缩收敛）。
          const extractive = buildExtractiveDigest(
            state.entries.slice(0, droppedCount),
            Math.floor(degradePlan.digest * 0.5),
          )
          if (extractive !== '') {
            const marker = `【提取式降级归档 #${firstDropped.seq}–#${lastDropped.seq}（LLM 摘要暂不可用）】`
            state.digest = state.digest === '' ? `${marker}\n${extractive}` : `${state.digest}\n${marker}\n${extractive}`
            state.digestFromSeq = state.digestFromSeq ?? firstDropped.seq
            state.digestToSeq = lastDropped.seq
          }
          state.entries = [
            {
              seq: lastDropped.seq,
              time: Date.now(),
              kind: 'note',
              text: `[系统] 自动归档失败（${errorText(error)}）；已直接裁剪 #${firstDropped.seq}–#${lastDropped.seq} 共 ${droppedCount} 条以维持预算${extractive !== '' ? '，关键事实首行已提取进滚动摘要' : ''}，原始细节仍可用 session_history_page 回查。`,
            },
            ...state.entries.slice(droppedCount),
          ]
          this.saveState(state)
        }
      }

      // ③ System Context 装配。
      this.broadcast({ kind: STREAM_FRAME_KINDS.activity, jobId, sessionId, label: '装配项目与日志上下文…' })
      const config = this.getConfig()
      const system = await this.assembleSystem(state, spill, config, signal)

      // ④ 对话消息层（预算内逐字保留最近若干轮）。
      const chatMessages = this.buildChatMessages(state)

      // ⑤ 当前提问作为最后一条用户消息（已在 chat 里，这里复用同文本构造独立 Message）。
      chatMessages.push(makeLlmUserMessage(question))

      // ⑥ 只读工具循环。
      const tools = this.buildToolsFor(state)
      const result = await runWitnessTurn({
        ctx: { llm: this.llm },
        route,
        system,
        chatMessages,
        tools,
        maxSteps: Number(config?.maxAgentSteps) || 6,
        // 单步输出上限可配置（含思考型模型的推理 token）；默认 32000。
        maxTokens: Number(config?.answerMaxTokens) || 32_000,
        // 流式停滞判死窗口：连续无任何分块（含思考增量）达此值才中止。
        idleTimeoutMs: Math.max(1_000, Number(config?.idleTimeoutMs) || 15_000),
        signal,
        onDelta: (delta_) => {
          streamedPartial += delta_
          this.broadcast({ kind: STREAM_FRAME_KINDS.delta, jobId, sessionId, text: delta_ })
        },
        onReasoning: (delta_) => {
          streamedReasoning += delta_
          this.broadcast({ kind: STREAM_FRAME_KINDS.reasoning, jobId, sessionId, text: delta_ })
        },
        onActivity: (label) => this.broadcast({ kind: STREAM_FRAME_KINDS.activity, jobId, sessionId, label }),
      })
      answer = result.answer
      turnUsage = result.usage
      turnReasoning = typeof result.reasoning === 'string' && result.reasoning !== '' ? result.reasoning : undefined
      turnSteps = result.steps
      turnToolCalls = result.toolCalls
      turnTimings = result.timings
    } catch (error) {
      let message = errorText(error)
      // 完整堆栈进宿主日志（面板只显示 message）。
      console.error('[dsh-witness] job failed:', jobId, error)
      const aborted = signal.aborted
      const abortReason = String(signal.reason?.message ?? signal.reason ?? '')
      // 停滞看门狗中止的是内部流信号（外层 signal 未必 aborted），
      // 因此停滞判定以错误文案为准；外层中止时再按 reason 区分超时与手动取消。
      const stalled = /stream stalled/i.test(message) || (aborted && /stream stalled/i.test(abortReason))
      const timedOut = stalled
        || (aborted && (/request timeout/i.test(abortReason) || /request timeout/i.test(message)))
      // 上游/路由类失败：附上可操作提示（切换模型即可绕开，不必干等提供商恢复）。
      // timed out / timeout / timed-out 各种写法都覆盖（不同提供商文案不一）。
      if (!aborted && /provider|upstream|\b50[0239]\b|unavailable|timed?[\s-]?out|econn/i.test(message)) {
        message += '（提示：可在面板右下角切换模型后重试）'
      }
      const idleSeconds = Math.round((Number(this.getConfig()?.idleTimeoutMs) || 15_000) / 1_000)
      answer = timedOut
        ? `（已中止：流式输出停滞——连续 ${idleSeconds} 秒未收到任何反馈。注意：只要还在吐字就不会被掐断，思考多久都可以。可重试、切换模型，或在通用配置调大 dsh-witness 的 idleTimeoutMs）`
        : aborted
          ? '（已取消）'
          : `出错了：${message}`
      this.finishJob(jobId, aborted && !timedOut ? JOB_STATUS.cancelled : JOB_STATUS.failed, message)
      if (!aborted || timedOut) this.broadcast({ kind: STREAM_FRAME_KINDS.failed, jobId, sessionId, message })
      // 中断前已流式生成的内容保留为独立气泡 —— 不让已产出的文字凭空消失。
      const partialText = streamedPartial.trim()
      if (partialText !== '') {
        const partialMessage = makeMessage('witness', partialText)
        // 思考过程一并保留（可能只有思考没有正文）。
        const partialReasoning = streamedReasoning.trim()
        if (partialReasoning !== '') partialMessage.reasoning = partialReasoning
        state.chat.push(partialMessage)
      }
      const errorMessage = makeMessage('witness', answer, 'error')
      state.chat.push(errorMessage)
      this.saveState(state)
      this.broadcast({ kind: STREAM_FRAME_KINDS.done, jobId, sessionId, message: errorMessage })
      return
    }

    const witnessMessage = makeMessage('witness', answer)
    // 用量遥测：整题耗时 + 各步 usage 累计 + 实际路由 + 步数/工具/LLM 计时。
    const metrics = {
      durationMs: Math.max(0, Date.now() - startedAt),
      ...(turnRoute !== undefined ? { route: `${turnRoute.provider}/${turnRoute.model}` } : {}),
      ...(turnSteps !== undefined ? { steps: turnSteps } : {}),
      ...(turnToolCalls !== undefined ? { toolCalls: turnToolCalls } : {}),
    }
    if (turnUsage !== undefined) metrics.usage = turnUsage
    if (turnTimings !== undefined) {
      metrics.llm = { count: turnTimings.llmCount, ms: Math.round(turnTimings.llmMs) }
      const toolNames = Object.keys(turnTimings.tools ?? {})
      if (toolNames.length > 0) metrics.tools = turnTimings.tools
    }
    witnessMessage.metrics = metrics
    // 思考过程透传（面板折叠展示）。
    if (turnReasoning !== undefined) witnessMessage.reasoning = turnReasoning
    state.stats = accumulateStats(state.stats, metrics)
    state.chat.push(witnessMessage)
    // 聊天层超预算时裁掉最老的轮次（有可见标记，不做静默丢弃）。
    this.trimChatToFit(state)
    // 先确保终态落盘，再广播 done —— 客户端收到 done 时状态必须已可持久读取。
    // finishJob 放进 finally：终态落盘即使异常也不得让任务卡死在 running（否则
    // 后续提问被 busy 锁永久卡住——这就是"上一轮已结束却仍报进行中"的根因之一）。
    try {
      await this.saveState(state, { flush: true })
    } catch (persistError) {
      console.error('[dsh-witness] final saveState failed:', persistError)
    } finally {
      this.finishJob(jobId, JOB_STATUS.done)
    }
    this.broadcast({ kind: STREAM_FRAME_KINDS.done, jobId, sessionId, message: witnessMessage })
  }

  /**
   * 任务收尾（清理定时器与映射，广播状态）。
   * @param {string} jobId
   * @param {string} status
   * @param {string} [note]
   */
  finishJob(jobId, status, note) {
    const job = this.jobs.get(jobId)
    if (job !== undefined) {
      job.status = status
      // 纯内存清理：unref 避免空转的定时器拖住宿主进程退出。
      const cleanup = setTimeout(() => { this.jobs.delete(jobId) }, 60_000)
      cleanup.unref?.()
    }
    this.broadcast({
      kind: STREAM_FRAME_KINDS.job,
      jobId,
      sessionId: job?.sessionId,
      status,
      ...(note === undefined ? {} : { note }),
    })
  }

  /**
   * 从指定消息处截断 witness 对话（含该消息本身），供“编辑重发”。
   * 只动 witness 自身 chat；主会话日志与项目文件不受任何影响。
   * @param {{ sessionId?: string, messageId?: string }} input
   * @returns {{ ok: boolean, remaining?: number, error?: string }}
   */
  editChatFrom(input) {
    const sessionId = typeof input?.sessionId === 'string' ? input.sessionId : ''
    const messageId = typeof input?.messageId === 'string' ? input.messageId : ''
    const state = this.states.get(sessionId)
    if (state === undefined) return { ok: false, error: '会话不存在' }
    if (messageId === '') return { ok: false, error: '缺少消息 id' }
    const busy = this.activeJobFor(sessionId)
    if (busy !== undefined) return { ok: false, error: '当前有进行中的回答，请先停止再编辑' }
    const index = state.chat.findIndex((message) => message.id === messageId)
    if (index < 0) return { ok: false, error: '消息不存在或已被清理' }
    state.chat = state.chat.slice(0, index)
    this.saveState(state)
    return { ok: true, remaining: state.chat.length }
  }

  /**
   * 取消任务。
   * @param {{ sessionId?: string, jobId?: string }} input
   */
  cancel(input) {
    const targets = [...this.jobs.values()].filter((job) =>
      (input.jobId !== undefined ? job.id === input.jobId : job.sessionId === input.sessionId)
      && (job.status === JOB_STATUS.queued || job.status === JOB_STATUS.running),
    )
    for (const job of targets) job.abort.abort(new Error('cancelled by user'))
    return { ok: true, cancelled: targets.map((job) => job.id) }
  }

  // ------------------------------------------------------------ 压缩与装配

  /**
   * 自动预算压缩：窗口超出预算的最老条目批量合并进滚动摘要。
   *
   * 这是"差分更新 + System Context"策略的核心步骤：
   * 常驻内存/请求体的只有 预算内窗口 + 有界摘要，其余全部沉淀为摘要文字，
   * 原始细节永远可以从磁盘（session_history_page / spill_expand）按需回查。
   *
   * @param {WitnessSessionState} state
   * @param {{ provider: string, model: string }} route
   * @param {{ signal?: AbortSignal, force?: boolean }} [options]
   */
  async compressToFit(state, route, options = {}) {
    const config = this.getConfig()
    const plan = planBudgets(config)
    // 单条估算：文本 + 行头开销。
    const costOf = (entry) => estimateTokens(entry.text) + 8

    // 滞回触发（force 旁路）：超过预算 25% 才压缩，且裁到预算的 75%，
    // 留出 50% 预算的缓冲带。窗口头部每删一条，其后全部字节的前缀缓存
    // 都会失效——低频大幅裁剪远比高频小幅裁剪省钱。
    if (options.force !== true) {
      let totalTokens = 0
      for (const entry of state.entries) totalTokens += costOf(entry)
      if (totalTokens <= Math.ceil(plan.window * 1.25)) return
    }

    const keepTokens = options.force === true ? plan.window : Math.max(1, Math.floor(plan.window * 0.75))
    const { window } = takeNewestWithinBudget(state.entries, costOf, keepTokens)
    const mustDrop = state.entries.length - window.length
    if (mustDrop <= 0 && !options.force) return

    const toMerge = options.force === true ? [...state.entries] : state.entries.slice(0, mustDrop)
    if (toMerge.length === 0 && options.force === true) {
      // 强制压缩但无窗口内容：仅对摘要本身做再压缩。
      if (state.digest !== '') {
        const { digest } = await mergeDigest({
          ctx: { llm: this.llm },
          route,
          existingDigest: state.digest,
          batch: [],
          renderBatch: async () => '',
          digestBudgetTokens: plan.digest,
          signal: options.signal,
          idleTimeoutMs: Math.max(1_000, Number(config?.idleTimeoutMs) || 15_000),
        })
        state.digest = digest
      }
      return
    }

    const fromSeq = toMerge[0].seq
    const toSeq = toMerge[toMerge.length - 1].seq
    this.broadcast({ kind: STREAM_FRAME_KINDS.activity, jobId: '', sessionId: state.sessionId, label: `归档 #${fromSeq}–#${toSeq} 到滚动摘要…` })
    const rendered = await renderTimeline(toMerge, { spillThresholdChars: Number.POSITIVE_INFINITY })
    const { digest } = await mergeDigest({
      ctx: { llm: this.llm },
      route,
      existingDigest: state.digest,
      batch: toMerge,
      renderBatch: async () => rendered,
      digestBudgetTokens: plan.digest,
      signal: options.signal,
      idleTimeoutMs: Math.max(1_000, Number(config?.idleTimeoutMs) || 15_000),
      summarizerRetries: Math.max(0, Number(config?.summarizerRetries ?? 2)),
    })
    state.digest = digest
    state.digestFromSeq = state.digestFromSeq ?? fromSeq
    state.digestToSeq = toSeq
    // 从窗口数组中移除已归档部分。
    state.entries = options.force === true ? [] : window
    // 兜底硬上限（配置极端缩小时防内存膨胀）。
    const hardCap = Number(config?.maxTimelineEntries) || 4_000
    if (state.entries.length > hardCap) state.entries = state.entries.slice(-hardCap)
    this.saveState(state)
  }

  /**
   * 组装 System Context（按前缀缓存友好度排序：越稳定的越靠前）。
   * 层序：身份铁律 → 使用说明（静态） → 滚动摘要（低频重写） → 活动窗口
   * （只追加） → 项目快照（半稳定） → 环境/时间戳（每次必变，必须垫底）。
   * 任何易变内容出现在长稳定段之前都会打碎提供商的前缀缓存。
   * @param {WitnessSessionState} state
   * @param {SpillStore} spill
   * @param {any} config
   * @param {AbortSignal} [signal]
   */
  async assembleSystem(state, spill, config, signal) {
    const sections = []
    sections.push([
      '你是 Witness —— DSH 里一位只读的项目开发观察员。',
      '你的职责：帮助用户把握主会话（另一个 AI 正在进行的工作）的开发现状。',
      '',
      '【不可逾越的铁律】',
      '- 你是永久只读的：没有任何写入文件、执行命令或影响主会话的工具；',
      '- 如果用户要求修改文件 / 执行操作，明确拒绝并解释你只能观察和解读；',
      '- 你的回答只陈述从日志与文件中读到的事实，不确定就说不确定，绝不编造。',
    ].join('\n'))

    // 静态使用说明紧跟身份铁律：跨提问逐字不变，最大化可缓存前缀
    // （此前被放在易变尾区，摘要/窗口任何一字节变化都会连坐打碎它）。
    sections.push([
      '【可用手段】',
      '- 更早的历史：调用 session_history_page 工具向前翻页；',
      '- 落盘内容的全文：调用 spill_expand 工具展开对应占位符；',
      '- 精确用量账单：助手消息开头的 [#seq usage] 标注是日志原始数值；',
      '  聚合统计直接调 session_usage_report 工具，不要凭文本体量估算 token；',
      '- 项目细节：list_dir / read_file / search_text / project_tree 工具。',
      '',
      '【回答方式】用用户的语言回答；结论要能对应到上面的 [seq] 编号或具体文件路径；',
      '信息不足时先用工具补齐再回答，而不是臆测。',
    ].join('\n'))

    // 滚动摘要层。
    if (state.digest !== '') {
      const coverage = state.digestFromSeq !== null
        ? `（覆盖 #${state.digestFromSeq} – #${state.digestToSeq ?? state.cursor}${state.headKnown ? '' : '，注意：日志更早的开头从未被读取过'}）`
        : ''
      sections.push(`【会话滚动摘要】${coverage}\n${state.digest}`)
    } else {
      sections.push('【会话滚动摘要】（暂无：全部已知活动都在下方窗口里）')
    }

    // 最近活动窗口（长叶子自动落盘占位；只追加，保住此前全部前缀）。
    const threshold = Math.max(200, Number(config?.spillThresholdChars) || 3_000)
    const windowText = await renderTimeline(state.entries, {
      spillThresholdChars: threshold,
      spillHook: async (origin, text) => {
        const record = await spill.put(state.sessionId, origin, text)
        return spillPlaceholder(record)
      },
      signal,
    })
    sections.push([
      '【最近活动窗口（逐字，旧→新）】',
      windowText === '' ? '（还没有可显示的活动）' : windowText,
    ].join('\n'))

    // 项目结构快照（带缓存；会随文件系统变化，放在窗口之后限制失效范围）。
    const treeText = await this.projectTreeSnapshot(state, signal)
    if (treeText !== '') sections.push(`【项目结构快照】\n${treeText}`)

    // 易变内容垫底：环境与当前时间每次提问都不同，绝不可出现在任何长稳定段之前。
    const now = new Date()
    const pad2 = (n) => String(n).padStart(2, '0')
    // 分钟粒度即可（与时间线戳一致）：秒级只会让这行每次都变成冷前缀。
    sections.push([
      `【环境】工作区根：${state.cwd ?? '(未知)'}｜目标会话：${state.sessionId}`,
      `现在：${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    ].join('\n'))
    return sections.join('\n\n')
  }

  /**
   * 项目结构快照（缓存 120 秒，避免每次提问都遍历磁盘）。
   * @param {WitnessSessionState} state
   * @param {AbortSignal} [signal]
   */
  async projectTreeSnapshot(state, signal) {
    if (state.cwd === undefined || state.cwd === '') return ''
    const resolved = resolveInside(state.cwd, '.')
    if (!resolved.ok) return ''
    const cached = this.treeCache.get(state.sessionId)
    if (cached !== undefined && cached.root === state.cwd && Date.now() - cached.at < TREE_CACHE_MS) {
      return cached.text
    }
    const tools = this.buildToolsFor(state)
    const result = await tools.execute('project_tree', { max_depth: 3 })
    if (signal?.aborted) throw new Error('witness aborted')
    const text = result.isError === true ? '' : result.content.map((block) => block.text).join('\n')
    this.treeCache.set(state.sessionId, { root: state.cwd, at: Date.now(), text })
    return text
  }

  /**
   * 把对话记录裁剪进聊天预算（最老的轮次替换为一行截断说明）。
   * @param {WitnessSessionState} state
   */
  trimChatToFit(state) {
    const plan = planBudgets(this.getConfig())
    const costOf = (message) => estimateTokens(message.text) + 6
    let used = 0
    let cutIndex = state.chat.length
    for (let i = state.chat.length - 1; i >= 0; i -= 1) {
      used += costOf(state.chat[i])
      if (used > plan.chat) {
        cutIndex = i + 1
        break
      }
      cutIndex = i
    }
    if (cutIndex > 0) {
      state.chat = [
        makeMessage('witness', `[更早的 ${cutIndex} 条 witness 对话因上下文预算被折叠；/compact 可主动压缩日志记忆，对话原文不受影响地保存在状态文件中]`, 'command'),
        ...state.chat.slice(cutIndex),
      ]
    }
  }

  /**
   * 构造本轮 LLM 对话消息（chat 层，预算内逐字）。
   * @param {WitnessSessionState} state
   */
  buildChatMessages(state) {
    const plan = planBudgets(this.getConfig())
    /** @type {ReturnType<typeof makeLlmUserMessage>[]} */
    const picked = []
    let used = 0
    for (let i = state.chat.length - 1; i >= 0; i -= 1) {
      const message = state.chat[i]
      if (message.kind === 'error') continue // 错误提示不必进入模型上下文。
      const cost = estimateTokens(message.text) + 6
      if (used + cost > plan.chat && picked.length > 0) break
      used += cost
      picked.unshift(makeLlmUserMessage(
        message.role === 'user' ? message.text : `[witness 此前回答]\n${message.text}`,
      ))
    }
    return picked
  }

  /**
   * 为某个会话构建绑定其根目录的只读工具组。
   * @param {WitnessSessionState} state
   */
  buildToolsFor(state) {
    const config = this.getConfig()
    const spill = this.spills.get(state.sessionId)
    return buildWitnessTools({
      rootOf: () => state.cwd ?? process.cwd(),
      maxReadFileBytes: Number(config?.maxReadFileBytes) || 65_536,
      extraIgnoreDirs: Array.isArray(config?.extraIgnoreDirs) ? config.extraIgnoreDirs : [],
      spill: spill ?? new SpillStore(this.dataDir),
      ingestor: this.ingestor,
      sessionIdOf: () => state.sessionId,
      // 原始 HistoryEntry[] → 时间线条目 → 文本（独立于差分游标，只读翻页）。
      // 单页渲染加字符硬上限：即使模型索要很大的 max_messages，也绝不把整本日志塞回上下文。
      renderHistoryPage: async (events) => {
        const projected = events
          .map((entry) => projectHistoryEntry(entry))
          .filter((projected) => projected !== undefined)
        const rendered = await renderTimeline(projected, { spillThresholdChars: Number.POSITIVE_INFINITY })
        if (rendered.length <= MAX_HISTORY_PAGE_CHARS) return rendered
        return `${rendered.slice(0, MAX_HISTORY_PAGE_CHARS)}\n…[历史页过长已截断，请用更小的 before_seq 分页读取]`
      },
      // 活动窗口条目（session_usage_report 聚合精确 usage 用）。
      usageWindow: () => state.entries,
    })
  }

  // -------------------------------------------------------------- 命令实现

  /**
   * 执行斜杠命令（作用域仅限 witness 自身）。
   * @param {WitnessSessionState} state
   * @param {SpillStore} spill
   * @param {string} name 规范命令名（'/help' 等）。
   * @param {string} _arg 参数（当前命令均不需要）。
   * @returns {Promise<ChatMessage>}
   */
  async runCommand(state, spill, name, _arg) {
    switch (name) {
      case WITNESS_COMMANDS.help: {
        const text = [
          'Witness 命令（仅作用于 witness 自身，绝不影响主会话）：',
          `• ${WITNESS_COMMANDS.status} — 查看上下文预算占用、同步游标、落盘数量与模型路由`,
          `• ${WITNESS_COMMANDS.compact} — 立即把最近活动窗口压缩进滚动摘要并释放上下文`,
          `• ${WITNESS_COMMANDS.clear} — 清空 witness 对话与记忆（不动会话日志与项目文件）`,
          `• ${WITNESS_COMMANDS.help} — 显示本帮助`,
        ].join('\n')
        return this.recordCommand(state, text)
      }
      case WITNESS_COMMANDS.status: {
        const plan = planBudgets(this.getConfig())
        const windowTokens = state.entries.reduce((sum, entry) => sum + estimateTokens(entry.text) + 8, 0)
        const chatTokens = state.chat.reduce((sum, m) => sum + estimateTokens(m.text) + 6, 0)
        const spillCount = spill.records.size
        let route = '未解析'
        try {
          const resolved = this.resolveRoute()
          route = `${resolved.provider} / ${resolved.model}`
        } catch (error) {
          route = `不可用（${errorText(error)}）`
        }
        const text = [
          `目标会话：${state.sessionId}`,
          `工作区：${state.cwd ?? '(未知)'}`,
          `同步游标：#${state.cursor}${state.headKnown ? '' : '（更早日志开头未读取）'}`,
          `滚动摘要：${state.digest === '' ? '（空）' : `${estimateTokens(state.digest)} tok（预算 ${plan.digest}）｜覆盖 #${state.digestFromSeq ?? '?'}–#${state.digestToSeq ?? '?'}`}`,
          `活动窗口：${windowTokens} tok / 预算 ${plan.window}｜共 ${state.entries.length} 条`,
          `对话记录：${chatTokens} tok / 预算 ${plan.chat}｜共 ${state.chat.length} 条`,
          `落盘占位：${spillCount} 个`,
          `模型路由：${route}`,
          `总预算：${plan.total} tok（估算口径，非精确分词）`,
        ].join('\n')
        return this.recordCommand(state, text)
      }
      case WITNESS_COMMANDS.compact: {
        const before = state.entries.length
        const route = this.resolveRouteSafe()
        if (route === undefined) return this.recordCommand(state, '无法压缩：没有可用模型路由（见 /status）')
        try {
          await this.compressToFit(state, route, { force: true })
          const text = `已完成压缩：活动窗口 ${before} → ${state.entries.length} 条；摘要 ${estimateTokens(state.digest)} tok。原始细节仍可通过 session_history_page / spill_expand 回查。`
          return this.recordCommand(state, text)
        } catch (error) {
          return this.recordCommand(state, `压缩失败：${errorText(error)}`)
        }
      }
      case WITNESS_COMMANDS.clear: {
        // 清空 witness 的对话与记忆；游标保留（避免下次重复摄取整段旧日志）。
        state.chat = []
        state.digest = ''
        state.digestFromSeq = null
        state.digestToSeq = null
        state.entries = []
        await spill.purgeSession(state.sessionId)
        spill.restore(undefined)
        spill.counter = 0
        state.spillIndex = undefined
        return this.recordCommand(state, '已清空 witness 的对话历史、摘要与落盘数据。主会话日志与项目文件未受任何影响；同步游标已保留，不会重复摄取旧内容。')
      }
      default:
        return this.recordCommand(state, `未知命令 ${name}。可用：${Object.values(WITNESS_COMMANDS).join(' ')}`)
    }
  }

  /**
   * 记录一条命令回执到对话。
   * @param {WitnessSessionState} state
   * @param {string} text
   */
  recordCommand(state, text) {
    const message = makeMessage('witness', text, 'command')
    state.chat.push(message)
    return message
  }

  /**
   * 不抛错版本的模型路由解析（命令场景用）。
   */
  resolveRouteSafe() {
    try {
      return this.resolveRoute()
    } catch {
      return undefined
    }
  }

  // ------------------------------------------------------------------ 快照

  /**
   * 给面板的状态快照（GET /state）。
   * @param {string | undefined} sessionId 缺省返回全部会话摘要。
   */
  async snapshot(sessionId) {
    if (sessionId === undefined) {
      const items = []
      for (const [id, state] of this.states) {
        items.push({ sessionId: id, cwd: state.cwd ?? null, cursor: state.cursor, messages: state.chat.length })
      }
      return { states: items }
    }
    const { state } = await this.ensureState(sessionId, undefined)
    const spill = this.spills.get(sessionId)
    return {
      state: {
        sessionId: state.sessionId,
        cwd: state.cwd ?? null,
        cursor: state.cursor,
        digest: state.digest,
        digestFromSeq: state.digestFromSeq,
        digestToSeq: state.digestToSeq,
        entries: state.entries.length,
        spillCount: spill?.records.size ?? 0,
        chat: state.chat,
        stats: state.stats,
      },
    }
  }

  /** 释放全部资源（插件卸载）。 */
  dispose() {
    this.disposed = true
    for (const job of this.jobs.values()) {
      job.abort.abort(new Error('plugin disposed'))
    }
    this.jobs.clear()
    for (const timer of this.saveTimers.values()) clearTimeout(timer)
    this.saveTimers.clear()
    this.subscribers.clear()
    this.states.clear()
    this.spills.clear()
    this.treeCache.clear()
  }
}

// ---------------------------------------------------------------- 辅助函数

/** 会话级用量统计的初始值。 */
function initialStats() {
  return {
    jobs: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    totalMs: 0,
    steps: 0,
    toolCalls: 0,
    llmMs: 0,
  }
}

/**
 * 规范化持久化读入的 stats（缺字段/非法值回退默认，保证后续累加安全）。
 * @param {unknown} raw
 */
function normalizeStats(raw) {
  const merged = initialStats()
  if (raw === undefined || raw === null || typeof raw !== 'object') return merged
  for (const key of Object.keys(merged)) {
    const value = Number(raw[key])
    if (Number.isFinite(value) && value >= 0) merged[key] = value
  }
  return merged
}

/**
 * 把一次回答的指标累计进会话统计（返回新对象，不改入参）。
 * @param {unknown} stats 现有统计（可能缺失）。
 * @param {{ durationMs: number, usage?: object, steps?: number, toolCalls?: number, llm?: { count: number, ms: number } }} metrics 本次回答指标。
 */
function accumulateStats(stats, metrics) {
  const next = normalizeStats(stats)
  next.jobs += 1
  next.totalMs += Math.max(0, Number(metrics.durationMs) || 0)
  next.steps += Math.max(0, Number(metrics.steps) || 0)
  next.toolCalls += Math.max(0, Number(metrics.toolCalls) || 0)
  const llm = metrics.llm
  if (llm !== undefined && typeof llm === 'object') {
    next.llmMs += Math.max(0, Number(llm.ms) || 0)
  }
  const usage = metrics.usage
  if (usage !== undefined && typeof usage === 'object') {
    for (const key of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens']) {
      const value = Number(usage[key])
      if (Number.isFinite(value) && value > 0) next[key] += value
    }
  }
  return next
}

/**
 * 构造一条对话消息。
 * @param {'user'|'witness'} role
 * @param {string} text
 * @param {'text'|'command'|'error'} [kind]
 * @returns {ChatMessage}
 */
function makeMessage(role, text, kind = 'text') {
  return {
    id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    time: Date.now(),
    kind,
  }
}

/**
 * 构造 LLM 请求用的用户消息（source 标记 plugin 来源）。
 * @param {string} text
 */
function makeLlmUserMessage(text) {
  return createUserMessage({
    content: [{ type: 'text', text }],
    source: { kind: 'plugin', plugin: '@linxin666/dsh-witness' },
  })
}

/** 会话 id → 文件名安全 key。 */
function safeFileKey(key) {
  return String(key).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 150) || 'default'
}
