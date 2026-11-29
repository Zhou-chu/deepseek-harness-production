/**
 * @linxin666/dsh-witness — 时间线渲染。
 *
 * 把 TimelineEntry[] 渲染成给模型看的紧凑文本。两条规则：
 *   1. 每行带 `[seq]` 前缀 —— 模型可以引用具体位置，也便于 session_history_page
 *      工具按 seq 定位回查；
 *   2. 单条叶子超过 spillThresholdChars 时调用落盘钩子，正文只留占位符。
 */

import { clipText } from './protocol.js'

/** 单条时间线条目渲染出的最大字符数（超过部分由截断标记兜底）。 */
const MAX_LINE_CHARS = 12_000

/**
 * 格式化条目时间戳：`[#seq·HH:MM]` —— seq 供模型引用，也让
 * session_history_page 的 before_seq 定位有据可依。
 * @param {number} seq
 * @param {number} time
 */
function stampOf(seq, time) {
  const date = new Date(time)
  const pad = (n) => String(n).padStart(2, '0')
  const clock = Number.isNaN(date.getTime()) ? '??:??' : `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return `[#${seq}·${clock}]`
}

/**
 * 渲染一批时间线条目为文本。
 *
 * @param {readonly import('./budget.js').TimelineEntry[]} entries 旧→新。
 * @param {object} [options]
 * @param {number} [options.spillThresholdChars] 超过该长度且提供 spillHook 时落盘。
 * @param {(origin: string, text: string) => Promise<string>} [options.spillHook]
 *        异步落盘钩子，返回占位符文本；缺省时不落盘、仅截断。
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<string>} 渲染文本（可能含占位符）；空数组 → 空串。
 */
export async function renderTimeline(entries, options = {}) {
  /** @type {string[]} */
  const lines = []
  let previousKind
  for (const entry of entries) {
    if (options.signal?.aborted) throw new Error('witness timeline render aborted')
    // 在 user 消息前空一行，视觉分组。
    if (entry.kind === 'user' && previousKind !== undefined && previousKind !== 'user') lines.push('')
    previousKind = entry.kind

    const stamp = stampOf(entry.seq, entry.time)
    switch (entry.kind) {
      case 'user':
        lines.push(`${stamp} 用户: ${await maybeSpill(entry.text, `user-message#${entry.seq}`, options)}`)
        break
      case 'assistant':
        lines.push(`${stamp} 助手: ${await maybeSpill(entry.text, `assistant#${entry.seq}`, options)}`)
        break
      case 'tool_call':
        lines.push(`${stamp} 工具 ${entry.name ?? '?'}: ${clipText(entry.text, 400).text}`)
        break
      case 'tool_result':
        lines.push(`${stamp} ${entry.name === 'RESULT(错误)' ? '✗' : '·'} 结果: ${await maybeSpill(entry.text, `tool-result#${entry.seq}`, options)}`)
        break
      case 'note':
        lines.push(`${stamp} ${entry.text}`)
        break
      default:
        lines.push(`${stamp} (${entry.kind})`)
    }
    if (entry.truncated === true) lines.push(`${stamp} …[该条内容过长已被截断]`)
  }
  return lines.join('\n')
}

/**
 * 长叶子落盘 / 短叶子原样返回。
 * @param {string} text
 * @param {string} origin
 * @param {{ spillThresholdChars?: number, spillHook?: (origin: string, text: string) => Promise<string> }} options
 * @returns {Promise<string>}
 */
async function maybeSpill(text, origin, options) {
  const threshold = typeof options.spillThresholdChars === 'number' ? options.spillThresholdChars : Infinity
  if (text.length <= threshold || options.spillHook === undefined) {
    return clipText(text, MAX_LINE_CHARS).text
  }
  try {
    return await options.spillHook(origin, text)
  } catch {
    // 落盘失败不阻塞渲染：退化为截断。
    return clipText(text, threshold).text
  }
}

/**
 * 渲染占位符行的统一格式（spill.js 的 record → 文本）。
 * @param {import('./spill.js').SpillRecord} record
 */
export function spillPlaceholder(record) {
  const head = record.preview.replace(/\s+/g, ' ').slice(0, 120)
  return [
    `⟪已落盘 ${record.ref}｜来源 ${record.origin}｜${record.lines} 行 / ${record.chars} 字符⟫`,
    `开头预览: ${head}`,
    `需要细节时调用 spill_expand 工具：{"ref":"${record.ref}"}。`,
  ].join(' ')
}
