/**
 * @linxin666/dsh-witness — 会话日志差分摄取。
 *
 * 数据源：宿主 sessions 服务的 `Session.snapshotEvents()`（直接读活会话事件日志，
 * 不接触磁盘上的持久化层，也不会唤醒/影响该会话的 agent）。
 *
 * 差分策略（游标式增量）：
 *   - 状态里持久化 lastSeq：已经"看过"的最大事件序号；
 *   - 每次提问前读一次快照，只把 seq > lastSeq 的事件投影成时间线条目追加；
 *   - 快照读取是内存内操作，真正的昂贵环节（投影/发送）由下游预算层约束；
 *   - session_history_page 工具走 historyPage()，只返回受 maxMessages 约束的一小页，
 *     绝不把整本日志塞回模型上下文。
 */

import { clipText } from './protocol.js'

/** 单次 history 请求的默认消息数（一页）。 */
const PAGE_MESSAGES = 40

/**
 * 从 HistoryEntry（宿主 sessions 历史行）提取扁平文本。
 * 只关心模型可见表面：user/message、assistant/message、tool/call、tool/result，
 * 以及 turn/start（用于分组空行的视觉分隔，投影为 note）。
 *
 * @param {{ event: { type: string, seq: number, time: number, data: any } }} entry
 * @returns {import('./budget.js').TimelineEntry | undefined}
 */
export function projectHistoryEntry(entry) {
  const event = entry?.event
  if (event === undefined || event === null) return undefined
  const base = { seq: event.seq ?? 0, time: event.time ?? Date.now() }
  switch (event.type) {
    case 'turn/start':
      return { ...base, kind: 'note', text: `— turn ${event.data?.turn ?? '?'} start —` }
    case 'user/message': {
      // 用户/注入消息：拼接全部 text 块；图片块以占位说明表示。
      const blocks = Array.isArray(event.data?.content) ? event.data.content : []
      const parts = []
      for (const block of blocks) {
        if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
        else if (block?.type === 'image') parts.push('[图片]')
      }
      const clipped = clipText(parts.join('\n'), 6_000)
      return { ...base, kind: 'user', text: clipped.text, truncated: clipped.truncated }
    }
    case 'assistant/message': {
      const message = event.data?.message
      const blocks = Array.isArray(message?.content) ? message.content : []
      const texts = blocks.filter((b) => b?.type === 'text').map((b) => String(b.text ?? ''))
      const toolCalls = blocks.filter((b) => b?.type === 'tool-call')
      // usage 数值标注必须前置：clipText 保头截尾，只有放在开头才能在超长消息中存活。
      // 主循环（dsh-agent-loop）把 usage 挂在事件数据层 data.usage；兼容旧形态 message.usage。
      const modelName = typeof message?.model === 'string' && message.model !== ''
        ? message.model
        : (typeof message?.source?.model === 'string' && message.source.model !== '' ? message.source.model : undefined)
      const usageTag = formatUsageTag(event.seq ?? 0, event.data?.usage ?? message?.usage, modelName)
      let text = usageTag !== undefined ? `${usageTag}\n${texts.join('\n')}` : texts.join('\n')
      if (toolCalls.length > 0) {
        const calls = toolCalls.map((c) => `→ 调用工具 ${String(c.name ?? '?')}(${clipText(String(c.arguments ?? ''), 160).text})`)
        text = text.length > 0 ? `${text}\n${calls.join('\n')}` : calls.join('\n')
      }
      if (event.data?.interrupted === true) text += '\n[被中断]'
      const clipped = clipText(text, 8_000)
      return { ...base, kind: 'assistant', text: clipped.text, truncated: clipped.truncated }
    }
    case 'tool/call':
      // assistant/message 已内联展示工具调用；这里跳过避免重复。
      return undefined
    case 'tool/result': {
      const message = event.data?.message
      const blocks = Array.isArray(message?.content) ? message.content : []
      const isError = message?.isError === true || event.data?.error !== undefined
      const textParts = []
      for (const block of blocks) {
        if (block?.type === 'text' && typeof block.text === 'string') textParts.push(block.text)
        else if (block?.type === 'tool-result' && Array.isArray(block.content)) {
          for (const inner of block.content) {
            if (inner?.type === 'text' && typeof inner.text === 'string') textParts.push(inner.text)
          }
        }
      }
      const joined = textParts.join('\n')
      const label = `${isError ? 'RESULT(错误)' : 'RESULT'}`
      const clipped = clipText(`${label} ${joined}`, 4_000)
      return { ...base, kind: 'tool_result', name: label, text: clipped.text, truncated: clipped.truncated }
    }
    default:
      // 未知/无关事件（todo/write、request/header、compaction 等）一律忽略。
      // compaction/summary 若存在则值得记录为 note —— 宿主自身的压缩摘要。
      if (typeof event.type === 'string' && event.type.includes('compaction')) {
        return { ...base, kind: 'note', text: `[主会话发生压缩: ${event.type}]` }
      }
      return undefined
  }
}

/**
 * 把 usage 数值压成一行机器可聚合标注。
 * 形如：[#42 usage] in=1200 out=340 cr=800 cw=64 rt=300 model=glm-5.2
 * 只含有值字段；无任何数值时不产生标注。
 */
function formatUsageTag(seq, usage, modelName) {
  if (usage === undefined || usage === null || typeof usage !== 'object') return undefined
  /** @type {string[]} */
  const pairs = []
  const num = (value) => {
    const n = Number(value)
    return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined
  }
  const inTok = num(usage.inputTokens)
  if (inTok !== undefined) pairs.push(`in=${inTok}`)
  const outTok = num(usage.outputTokens)
  if (outTok !== undefined) pairs.push(`out=${outTok}`)
  const crTok = num(usage.cacheReadTokens)
  if (crTok !== undefined) pairs.push(`cr=${crTok}`)
  const cwTok = num(usage.cacheWriteTokens)
  if (cwTok !== undefined) pairs.push(`cw=${cwTok}`)
  const rtTok = num(usage.reasoningTokens)
  if (rtTok !== undefined) pairs.push(`rt=${rtTok}`)
  if (typeof modelName === 'string' && modelName !== '') pairs.push(`model=${modelName}`)
  return pairs.length > 0 ? `[#${seq} usage] ${pairs.join(' ')}` : undefined
}

/**
 * 把一页 HistoryEntry 投影并过滤出 cursor 之后的部分。
 * @param {readonly Array<{ event: any }>} events
 * @param {number} cursor 当前 lastSeq。
 * @returns {import('./budget.js').TimelineEntry[]}
 */
export function projectPageAfter(events, cursor) {
  /** @type {import('./budget.js').TimelineEntry[]} */
  const out = []
  for (const entry of events) {
    const projected = projectHistoryEntry(entry)
    if (projected !== undefined && projected.seq > cursor) out.push(projected)
  }
  out.sort((a, b) => a.seq - b.seq)
  return out
}

/**
 * 差分摄取器。
 */
export class SessionIngestor {
  /**
   * @param {{ get(id: string): { snapshotEvents(): Array<{ type: string, seq: number, time: number, data: any }> } | undefined }} sessions
   *        宿主 sessions 服务（SessionStore，直接读活会话事件日志）。
   */
  constructor(sessions) {
    this.sessions = sessions
  }

  /**
   * 拉取 sessionId 日志中 seq > cursor 的全部可投影事件。
   * @param {string} sessionId 主会话 id。
   * @param {number} cursor 状态中已见的最大 seq。
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<{ entries: import('./budget.js').TimelineEntry[], newCursor: number, oldestKnown: number | null, pages: number }>}
   */
  async fetchDelta(sessionId, cursor, options = {}) {
    const session = this.sessions.get(sessionId)
    const log = session === undefined ? [] : session.snapshotEvents()
    if (options.signal?.aborted) throw new Error('witness ingest aborted')

    // 快照返回完整 live 日志：一次性投影出 cursor 之后的增量。内存内快照读取
    // 代价低，真正昂贵的是投影/发送，已由下游预算层与 historyPage 分页约束。
    const projected = projectPageAfter(log.map((event) => ({ event })), cursor)
    // 快照内理论上不重复；重建/翻页边界兜底去重。
    const deduped = projected.filter((entry, index) => index === 0 || entry.seq !== projected[index - 1].seq)
    let newCursor = cursor
    for (const entry of deduped) newCursor = Math.max(newCursor, entry.seq)
    // 日志已见最早 seq（判定 headKnown：是否为 1 / 是否触达日志开头）。
    let oldestKnown = null
    for (const event of log) {
      const seq = event?.seq
      if (typeof seq === 'number') oldestKnown = oldestKnown === null ? seq : Math.min(oldestKnown, seq)
    }
    return { entries: deduped, newCursor, oldestKnown, pages: 1 }
  }

  /**
   * 请求一页历史（session_history_page 工具用）。beforeSeq 缺省读尾页。
   * 只返回受 maxMessages 约束的一小页，绝不把整本日志塞给模型。
   * @param {string} sessionId
   * @param {number | undefined} beforeSeq
   * @param {AbortSignal} [signal]
   * @param {number} [maxMessages]
   * @returns {Promise<{ events: Array<{ event: any }>, hasMore: boolean, oldestSeq: number | undefined }>}
   */
  async historyPage(sessionId, beforeSeq, signal, maxMessages = PAGE_MESSAGES) {
    const session = this.sessions.get(sessionId)
    const log = session === undefined ? [] : session.snapshotEvents()
    if (signal?.aborted) throw new Error('witness ingest aborted')
    const limit = Math.max(1, Math.floor(maxMessages) || PAGE_MESSAGES)
    // 日志按追加序（seq 升序）。beforeSeq 只取该序号之前的事件。
    const scoped = beforeSeq === undefined ? log : log.filter((event) => (event?.seq ?? 0) < beforeSeq)
    const page = scoped.slice(-limit)
    const events = page.map((event) => ({ event }))
    let oldestSeq
    for (const event of page) {
      const seq = event?.seq
      if (typeof seq === 'number') oldestSeq = oldestSeq === undefined ? seq : Math.min(oldestSeq, seq)
    }
    return { events, hasMore: scoped.length > page.length, oldestSeq }
  }
}
