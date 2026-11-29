/**
 * @linxin666/dsh-witness — 大块内容落盘（spill）存储。
 *
 * 灵感来自宿主自身的 dsh-spill 体系：上下文里的"重内容"不常驻内存/请求体，
 * 落盘为纯文本文件，上下文中只保留一行占位符索引。模型需要细节时通过
 * spill_expand 工具按行窗口回查磁盘。
 *
 * 布局：~/.dsh/witness/spill/<sessionKey>/<seq>-<hash8>.txt
 *   - sessionKey 是主会话 sessionId 的文件名安全形式；
 *   - hash8 取自内容 sha256 前 8 位，天然去重且便于人眼比对。
 *
 * 本模块只管理"witness 自己的数据"，永不触碰项目文件与会话日志。
 */

import fsp from 'node:fs/promises'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

/**
 * 把任意 key 转成文件名安全的字符串。
 * @param {string} key
 */
export function safeKey(key) {
  return String(key).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'default'
}

/**
 * 内容指纹（前 8 位 hex）。
 * @param {string} text
 */
function hash8(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 8)
}

/**
 * 单个落盘条目的元数据（进入状态文件，也随占位符文本出现）。
 * @typedef {object} SpillRecord
 * @property {string} ref 占位符引用 id（形如 `spill-<n>-<hash8>`）。
 * @property {string} file 落盘文件的绝对路径。
 * @property {string} origin 内容来源说明（如 `tool-result:read_file`）。
 * @property {number} chars 原始字符数。
 * @property {number} lines 原始行数。
 * @property {string} preview 头部预览（≤200 字符）。
 */

/**
 * Spill 存储。
 */
export class SpillStore {
  /**
   * @param {string} rootDir 存储根（~/.dsh/witness）。
   */
  constructor(rootDir) {
    this.rootDir = rootDir
    /** @type {Map<string, SpillRecord>} ref → record（跨会话聚合，ref 全局唯一）。 */
    this.records = new Map()
    /** @type {number} 会话内自增序号。 */
    this.counter = 0
  }

  /**
   * 写入一段大文本，返回占位符记录。
   * @param {string} sessionKey 主会话 id（用于分目录）。
   * @param {string} origin 来源说明。
   * @param {string} text 原始内容。
   * @returns {Promise<SpillRecord>}
   */
  async put(sessionKey, origin, text) {
    const dir = path.join(this.rootDir, 'spill', safeKey(sessionKey))
    await fsp.mkdir(dir, { recursive: true })
    this.counter += 1
    const ref = `spill-${this.counter}-${hash8(text)}`
    const file = path.join(dir, `${String(this.counter).padStart(5, '0')}-${hash8(text)}.txt`)
    await fsp.writeFile(file, text, 'utf8')
    const lines = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length
    /** @type {SpillRecord} */
    const record = {
      ref,
      file,
      origin,
      chars: text.length,
      lines,
      preview: text.slice(0, 200),
    }
    this.records.set(ref, record)
    return record
  }

  /**
   * 按引用读取落盘内容的一个行窗口。
   * @param {string} ref 占位符引用。
   * @param {number} [offsetLine] 起始行（1-based；缺省 1）。
   * @param {number} [maxLines] 最多返回行数。
   * @returns {Promise<{ ok: true, text: string, totalLines: number, offsetLine: number, hasMore: boolean } | { ok: false, reason: string }>}
   */
  async expand(ref, offsetLine = 1, maxLines = 400) {
    const record = this.records.get(String(ref ?? ''))
    if (record === undefined) return { ok: false, reason: `unknown spill reference: ${ref}` }
    let raw
    try {
      raw = await fsp.readFile(record.file, 'utf8')
    } catch (error) {
      return { ok: false, reason: `spill file unreadable: ${error instanceof Error ? error.message : String(error)}` }
    }
    const allLines = raw.split(/\r\n|\r|\n/)
    const start = Math.max(1, Math.floor(offsetLine))
    const end = Math.min(allLines.length, start - 1 + Math.max(1, Math.floor(maxLines)))
    const slice = allLines.slice(start - 1, end)
    return {
      ok: true,
      text: slice.join('\n'),
      totalLines: allLines.length,
      offsetLine: start,
      hasMore: end < allLines.length,
    }
  }

  /**
   * 序列化索引（随会话状态持久化；重启后 restore 恢复）。
   * @returns {{ counter: number, records: SpillRecord[] }}
   */
  toJSON() {
    return { counter: this.counter, records: [...this.records.values()] }
  }

  /**
   * 从持久化索引恢复（文件本体已在磁盘上，无需重建）。
   * @param {{ counter?: number, records?: SpillRecord[] } | undefined} data
   */
  restore(data) {
    if (data === undefined || data === null) return
    this.counter = typeof data.counter === 'number' ? data.counter : 0
    this.records.clear()
    for (const record of Array.isArray(data.records) ? data.records : []) {
      if (record && typeof record.ref === 'string' && typeof record.file === 'string') {
        // 仅当文件确实存在时才恢复，避免悬挂引用。
        if (fs.existsSync(record.file)) this.records.set(record.ref, record)
      }
    }
  }

  /**
   * 清空某会话的落盘目录（仅 witness 自有数据）。
   * @param {string} sessionKey
   */
  async purgeSession(sessionKey) {
    const dir = path.join(this.rootDir, 'spill', safeKey(sessionKey))
    await fsp.rm(dir, { recursive: true, force: true })
    for (const [ref, record] of [...this.records]) {
      if (record.file.startsWith(dir + path.sep)) this.records.delete(ref)
    }
  }
}
