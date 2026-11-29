/**
 * @linxin666/dsh-witness — token 估算与分层预算裁剪。
 *
 * 为什么不用精确 tokenizer：宿主进程没有也不该为观察员引入模型专属分词器。
 * 这里用 CJK 感知的启发式估算：
 *   - ASCII 连续文本 ≈ 4 字符/token（业界通用近似）；
 *   - CJK 字符 ≈ 1 字符/token 偏保守上浮 20%（现代 BPE 对汉字约 0.8~1.2）；
 *   - 其余非 ASCII（西文重音符、emoji 等）按 2 字符/token 计。
 * 估算只用于预算分配，误差 ±20% 不影响正确性（各层留有安全边际）。
 */

/**
 * 估算一段 UTF-16 文本的 token 数。
 * @param {string} text
 * @returns {number}
 */
export function estimateTokens(text) {
  const raw = String(text ?? '')
  let ascii = 0
  let cjk = 0
  let other = 0
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0
    if (code >= 0x2E80 && code <= 0x9FFF) cjk += ch.length        // CJK 部首/汉字/日文假名等
    else if (code >= 0xF900 && code <= 0xFAFF) cjk += ch.length   // CJK 兼容表意
    else if (code >= 0x3000 && code <= 0x303F) cjk += ch.length   // CJK 标点
    else if (code >= 0xFF00 && code <= 0xFFEF) cjk += ch.length   // 全角形式
    else if (code <= 0x7F) ascii += 1
    else other += ch.length
  }
  // Math.ceil 保证任何非空文本至少计 1 token。
  return Math.ceil(ascii / 4 + cjk * 1.2 + other / 2) || (raw.length > 0 ? 1 : 0)
}

/**
 * 一条时间线条目的形状（session-ingest 产出、timeline 渲染消费）。
 * @typedef {object} TimelineEntry
 * @property {number} seq 会话事件序号（游标推进依据）。
 * @property {number} time 事件时间（epoch ms）。
 * @property {'user'|'assistant'|'tool_call'|'tool_result'|'note'} kind 条目种类。
 * @property {string} [name] tool_call 的工具名。
 * @property {string} text 已扁平化的文本内容（可能已被 clip）。
 * @property {boolean} [truncated] 文本是否被截断过。
 */

/**
 * 从最新往回收集条目直到预算耗尽（消息边界对齐：整条要么进窗口要么不进）。
 * @template T 承载 text 字段的条目类型。
 * @param {readonly T[]} entries 时间序（旧→新）排列的条目。
 * @param {(item: T) => number} tokenOf 单条 token 估算函数。
 * @param {number} budgetTokens 窗口预算。
 * @returns {{ window: T[], tokens: number, droppedCount: number }}
 */
export function takeNewestWithinBudget(entries, tokenOf, budgetTokens) {
  /** @type {T[]} */
  const picked = []
  let used = 0
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const item = entries[i]
    const cost = tokenOf(item)
    if (used + cost > budgetTokens && picked.length > 0) break
    // 单条超预算也放入（否则窗口可能永远为空）；下一轮压缩会把它落盘。
    used += cost
    picked.push(item)
  }
  picked.reverse()
  return { window: picked, tokens: used, droppedCount: entries.length - picked.length }
}

/**
 * 分层预算的静态视图（用于 /status 与装配时的决策）。
 * @typedef {object} BudgetPlan
 * @property {number} total 总预算。
 * @property {number} systemFixed 系统提示固定占用估算。
 * @property {number} window 窗口层预算。
 * @property {number} digest 摘要层预算。
 * @property {number} chat 对话层预算。
 * @property {number} reserveOutput 输出保留。
 */

/**
 * 由总预算推导各分层预算（config 显式值优先，缺省按比例分配）。
 * @param {{ maxContextTokens: number, windowBudgetTokens?: number, digestBudgetTokens?: number, chatBudgetTokens?: number }} cfg
 * @returns {BudgetPlan}
 */
export function planBudgets(cfg) {
  const total = Math.max(4_000, Math.floor(cfg.maxContextTokens))
  // 输出与系统提示固定预留 ~25%；剩余 75% 按 窗口 55% / 摘要 20% / 对话 25% 分配。
  const spendable = Math.floor(total * 0.75)
  const pick = (explicit, fallback) => (
    typeof explicit === 'number' && explicit > 0 ? Math.min(explicit, spendable) : fallback
  )
  return {
    total,
    systemFixed: total - spendable,
    window: pick(cfg.windowBudgetTokens, Math.floor(spendable * 0.55)),
    digest: pick(cfg.digestBudgetTokens, Math.floor(spendable * 0.2)),
    chat: pick(cfg.chatBudgetTokens, Math.floor(spendable * 0.25)),
    reserveOutput: 0,
  }
}
