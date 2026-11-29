/**
 * @linxin666/dsh-witness — 只读工具集。
 *
 * 安全模型（三层，缺一不可）：
 *   1. 工具清单里根本不存在任何写操作/命令执行工具；
 *   2. 所有路径参数经 guard.resolveInside + verifyRealpathInside 双重校验，
 *      只允许主会话 cwd 之内；
 *   3. 模型幻觉出的未知工具名在 executor 里得到显式错误回执，不会抛断循环。
 *
 * 遍历类工具统一忽略 node_modules/.git 等噪声目录并限制条目数，
 * 防止把一次提问变成对整个磁盘的扫描。
 */

import fsp from 'node:fs/promises'
import path from 'node:path'
import { resolveInside, verifyRealpathInside, shouldIgnoreDir, humanBytes } from './guard.js'
import { clipText } from './protocol.js'

/** 单次遍历的默认与硬上限。 */
const LIMITS = Object.freeze({
  maxDepth: 8,
  maxEntries: 2_000,
  listDefaultDepth: 1,
  treeDefaultDepth: 3,
  searchMaxResults: 30,
  searchMaxFileBytes: 1_048_576,
})

/**
 * @typedef {object} ToolParam
 * @property {string} name
 * @property {string} type 'string' | 'number' | 'boolean'
 * @property {string} description
 * @property {boolean} [required]
 */

/**
 * 构造一个 JSON Schema 形状的工具描述（dsh-llm.ToolSchema 兼容）。
 * @param {string} name
 * @param {string} description
 * @param {ToolParam[]} params
 */
function schema(name, description, params) {
  /** @type {Record<string, unknown>} */
  const properties = {}
  /** @type {string[]} */
  const required = []
  for (const param of params) {
    properties[param.name] = { type: param.type, description: param.description }
    if (param.required === true) required.push(param.name)
  }
  return {
    name,
    description,
    parameters: { type: 'object', properties, ...(required.length > 0 ? { required } : {}) },
  }
}

/** 统一的工具结果包装。 */
function ok(text) {
  return { content: [{ type: 'text', text }], isError: false }
}
function fail(text) {
  return { content: [{ type: 'text', text: `错误：${text}` }], isError: true }
}

/**
 * 解析并复核一个路径参数；返回绝对路径或错误对象。
 * @param {string} root
 * @param {unknown} target 用户传入（可为空 → 根）。
 */
async function safePath(root, target) {
  const resolved = resolveInside(root, typeof target === 'string' && target.trim() !== '' ? target : '.')
  if (!resolved.ok) return resolved
  const real = verifyRealpathInside(root, resolved.absolute)
  if (!real.ok) return real
  return { ok: true, absolute: resolved.absolute }
}

/**
 * @typedef {object} WitnessToolDeps
 * @property {(root: string) => string} rootOf 取当前会话根目录。
 * @property {{ expand(ref: string, offsetLine?: number, maxLines?: number): Promise<{ ok: any }> }} spill SpillStore。
 * @property {{ historyPage(sessionId: string, beforeSeq?: number, signal?: AbortSignal): Promise<any> }} [ingestor]
 *        SessionIngestor（提供 session_history_page 用）。
 * @property {() => string | undefined} sessionIdOf 当前主会话 id。
 * @property {(events: readonly any[]) => Promise<string>} renderHistoryPage 把 HistoryEntry[] 渲染为文本。
 * @property {() => ReadonlyArray<{ seq: number, kind: string, text: string }> | undefined} [usageWindow] 取活动窗口条目（session_usage_report 用）。
 * @property {readonly string[]} extraIgnoreDirs 配置追加的忽略目录。
 */

/**
 * 构建 witness 的全部只读工具。
 * @param {WitnessToolDeps} deps
 * @returns {{ schemas: Array<{ name: string, description: string, parameters: object }>, execute: (name: string, args: unknown) => Promise<{ content: Array<{ type: string, text: string }>, isError?: boolean }> }}
 */
export function buildWitnessTools(deps) {
  /** @type {Array<{ name: string, description: string, parameters: object }>} */
  const schemas = [
    schema('list_dir', '列出项目内某个目录的直接子项（名称、类型、大小）。path 缺省为工作区根。', [
      { name: 'path', type: 'string', description: '目录路径（相对工作区根或绝对路径，必须在根内）' },
      { name: 'limit', type: 'number', description: '最多返回条目数，缺省 200' },
    ]),
    schema('read_file', '读取项目内一个文本文件的内容片段。大文件请用 offset_line/max_bytes 分段读取。', [
      { name: 'path', type: 'string', description: '文件路径（相对工作区根或绝对路径）', required: true },
      { name: 'offset_line', type: 'number', description: '起始行（1-based），缺省 1' },
      { name: 'max_bytes', type: 'number', description: `本次最多返回的字节数，上限 ${deps.maxReadFileBytes ?? 65_536}` },
    ]),
    schema('search_text', '在工作区文本文件中做正则/子串搜索（自动跳过 node_modules 等）。返回文件、行号与该行内容。', [
      { name: 'query', type: 'string', description: '搜索文本或正则表达式', required: true },
      { name: 'path', type: 'string', description: '限定搜索的子目录，缺省整个工作区' },
      { name: 'max_results', type: 'number', description: `最多返回条数，缺省 ${LIMITS.searchMaxResults}` },
    ]),
    schema('project_tree', '以缩进树形式展示项目结构（忽略依赖目录）。适合回答"项目结构是什么"。', [
      { name: 'max_depth', type: 'number', description: `最大深度（1-${LIMITS.maxDepth}），缺省 ${LIMITS.treeDefaultDepth}` },
    ]),
    schema('session_history_page', '读取主会话日志更早的一页原始事件（按消息边界分页）。用于回查窗口之外的旧活动；不影响差分游标。', [
      { name: 'before_seq', type: 'number', description: '返回此序号之前的事件；缺省从最新开始' },
      { name: 'max_messages', type: 'number', description: '本页最多包含的消息数，缺省 20' },
    ]),
    schema('spill_expand', '展开一个"已落盘占位符"的完整内容（按行窗口）。ref 来自上下文中的 ⟪已落盘 spill-…⟫ 标记。', [
      { name: 'ref', type: 'string', description: '占位符引用 id', required: true },
      { name: 'offset_line', type: 'number', description: '起始行（1-based），缺省 1' },
      { name: 'max_lines', type: 'number', description: '最多返回行数，缺省 400' },
    ]),
    schema('session_usage_report', '聚合活动窗口内主会话助手消息开头的 [#seq usage] 精确 token 数值（来自日志 usage 字段），输出合计、消息数与 turn 分段。用于用量/成本/耗时分析，无需逐条估算。', []),
  ]

  /**
   * 执行一个工具调用。
   * @param {string} name
   * @param {unknown} rawArgs 模型给出的 arguments JSON 已解析后的对象。
   */
  const execute = async (name, rawArgs) => {
    const args = (rawArgs !== null && typeof rawArgs === 'object') ? /** @type {Record<string, unknown>} */ (rawArgs) : {}
    try {
      switch (name) {
        case 'list_dir': return await toolListDir(deps, args)
        case 'read_file': return await toolReadFile(deps, args)
        case 'search_text': return await toolSearchText(deps, args)
        case 'project_tree': return await toolProjectTree(deps, args)
        case 'session_history_page': return await toolHistoryPage(deps, args)
        case 'spill_expand': return await toolSpillExpand(deps, args)
        case 'session_usage_report': return toolUsageReport(deps)
        default:
          // 幻觉工具名：显式回执，提示可用工具。
          return fail(`未知工具 "${name}"。witness 是只读观察者，可用工具：${schemas.map((s) => s.name).join(', ')}`)
      }
    } catch (error) {
      return fail(error instanceof Error ? error.message : String(error))
    }
  }

  return { schemas, execute }
}

/**
 * list_dir 实现。
 */
async function toolListDir(deps, args) {
  const checked = await safePath(deps.rootOf(), args.path)
  if (!checked.ok) return fail(checked.reason)
  const limit = clampInt(args.limit, 1, 500, 200)
  const dirents = await fsp.readdir(checked.absolute, { withFileTypes: true })
  /** @type {string[]} */
  const lines = []
  for (const dirent of dirents.sort((a, b) => a.name.localeCompare(b.name))) {
    if (lines.length >= limit) {
      lines.push(`…[还有 ${dirents.length - limit} 项未显示]`)
      break
    }
    if (dirent.isDirectory()) lines.push(`${dirent.name}/`)
    else if (dirent.isFile()) {
      let size = 0
      try {
        size = (await fsp.stat(path.join(checked.absolute, dirent.name))).size
      } catch { /* stat 失败不致命 */ }
      lines.push(`${dirent.name} (${humanBytes(size)})`)
    } else lines.push(`${dirent.name} (链接)`)
  }
  return ok(lines.length > 0 ? lines.join('\n') : '(空目录)')
}

/**
 * read_file 实现：行窗口 + 字节上限双约束。
 */
async function toolReadFile(deps, args) {
  const checked = await safePath(deps.rootOf(), args.path)
  if (!checked.ok) return fail(checked.reason)
  const maxBytes = Math.min(
    clampInt(args.max_bytes, 256, deps.maxReadFileBytes ?? 65_536, deps.maxReadFileBytes ?? 65_536),
    deps.maxReadFileBytes ?? 65_536,
  )
  const offsetLine = clampInt(args.offset_line, 1, Number.MAX_SAFE_INTEGER, 1)
  let raw
  try {
    raw = await fsp.readFile(checked.absolute, 'utf8')
  } catch (error) {
    return fail(`无法读取（可能是二进制或不存在）：${error instanceof Error ? error.message : String(error)}`)
  }
  const allLines = raw.split(/\r\n|\r|\n/)
  const start = Math.min(offsetLine, Math.max(1, allLines.length))
  /** @type {string[]} */
  const picked = []
  let bytes = 0
  for (let i = start - 1; i < allLines.length; i += 1) {
    const line = allLines[i]
    const cost = Buffer.byteLength(line + '\n', 'utf8')
    if (bytes + cost > maxBytes && picked.length > 0) {
      picked.push(`…[已达单次读取字节上限 ${humanBytes(maxBytes)}，用 offset_line=${i + 1} 继续]`)
      break
    }
    bytes += cost
    picked.push(`${i + 1}\t${line}`)
  }
  const header = `${args.path ?? ''} 共 ${allLines.length} 行，显示自第 ${start} 行起 ${humanBytes(bytes)}：`
  return ok(`${header}\n${picked.join('\n')}`)
}

/**
 * search_text 实现：受限深度遍历 + 逐行匹配。
 */
async function toolSearchText(deps, args) {
  const query = String(args.query ?? '')
  if (query.trim() === '') return fail('query 不能为空')
  const checked = await safePath(deps.rootOf(), args.path)
  if (!checked.ok) return fail(checked.reason)
  const maxResults = clampInt(args.max_results, 1, LIMITS.searchMaxResults * 2, LIMITS.searchMaxResults)
  /** @type {RegExp | undefined} */
  let matcher
  try {
    matcher = new RegExp(query, 'i')
  } catch {
    matcher = undefined // 非法正则退化为子串匹配。
  }
  /** @type {string[]} */
  const results = []
  let scannedFiles = 0
  let truncated = false

  const walk = async (dir, depth) => {
    if (results.length >= maxResults || truncated) return
    if (depth > LIMITS.maxDepth) return
    let dirents
    try {
      dirents = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const dirent of dirents.sort((a, b) => a.name.localeCompare(b.name))) {
      if (results.length >= maxResults || truncated) return
      const full = path.join(dir, dirent.name)
      if (dirent.isDirectory()) {
        if (!shouldIgnoreDir(dirent.name, deps.extraIgnoreDirs)) await walk(full, depth + 1)
        continue
      }
      if (!dirent.isFile()) continue
      let stat
      try {
        stat = await fsp.stat(full)
      } catch { continue }
      if (stat.size > LIMITS.searchMaxFileBytes) continue
      let content
      try {
        content = await fsp.readFile(full, 'utf8')
      } catch { continue } // 二进制等不可解码文件跳过。
      scannedFiles += 1
      const relPath = path.relative(deps.rootOf(), full) || full
      const lines = content.split(/\r\n|\r|\n/)
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]
        const hit = matcher !== undefined ? matcher.test(line) : line.includes(query)
        if (!hit) continue
        if (results.length >= maxResults) {
          truncated = true
          break
        }
        results.push(`${relPath}:${i + 1}: ${clipText(line.trim(), 240).text}`)
      }
    }
  }

  await walk(checked.absolute, 0)
  if (results.length === 0) return ok('(无匹配)')
  const suffix = truncated ? `\n…[结果已达上限，仅显示前 ${results.length} 条；已扫描 ${scannedFiles} 个文件]` : ''
  return ok(`搜索 "${query}"（${scannedFiles} 个文件，${results.length} 处命中）：\n${results.join('\n')}${suffix}`)
}

/**
 * project_tree 实现。
 */
async function toolProjectTree(deps, args) {
  const root = deps.rootOf()
  const maxDepth = clampInt(args.max_depth, 1, LIMITS.maxDepth, LIMITS.treeDefaultDepth)
  /** @type {string[]} */
  const lines = []
  let entries = 0
  let clipped = false

  /**
   * @param {string} dir
   * @param {number} depth
   * @param {string} indent
   */
  const walk = async (dir, depth, indent) => {
    if (clipped || depth > maxDepth || entries >= LIMITS.maxEntries) {
      if (entries >= LIMITS.maxEntries) clipped = true
      return
    }
    let dirents
    try {
      dirents = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    const visible = dirents.filter((d) => !(d.isDirectory() && shouldIgnoreDir(d.name, deps.extraIgnoreDirs)))
    visible.sort((a, b) => {
      const aDir = a.isDirectory() ? 0 : 1
      const bDir = b.isDirectory() ? 0 : 1
      return aDir - bDir || a.name.localeCompare(b.name)
    })
    for (let i = 0; i < visible.length; i += 1) {
      if (entries >= LIMITS.maxEntries) {
        clipped = true
        break
      }
      const dirent = visible[i]
      const last = i === visible.length - 1
      const branch = last ? '└─ ' : '├─ '
      lines.push(`${indent}${branch}${dirent.name}${dirent.isDirectory() ? '/' : ''}`)
      entries += 1
      if (dirent.isDirectory()) {
        await walk(path.join(dir, dirent.name), depth + 1, `${indent}${last ? '   ' : '│  '}`)
      }
    }
  }

  lines.push(`${path.basename(root)}/`)
  await walk(root, 1, '')
  if (clipped) lines.push(`…[树已截断于 ${entries} 项；可减小 max_depth 或用 list_dir 逐层查看]`)
  return ok(lines.join('\n'))
}

/**
 * session_history_page 实现：只读翻页，绝不推进游标。
 * 依赖缺失时给出可读回执而不是崩溃（deps 由调用方按需注入）。
 */
async function toolHistoryPage(deps, args) {
  if (typeof deps.sessionIdOf !== 'function' || typeof deps.ingestor?.historyPage !== 'function'
    || typeof deps.renderHistoryPage !== 'function') {
    return fail('会话日志服务不可用（宿主未提供 history 依赖）')
  }
  const sessionId = deps.sessionIdOf()
  if (sessionId === undefined) return fail('当前没有目标会话')
  const beforeSeq = typeof args.before_seq === 'number' ? args.before_seq : undefined
  const maxMessages = clampInt(args.max_messages, 1, 200, 20)
  const page = await deps.ingestor.historyPage(sessionId, beforeSeq, undefined, maxMessages)
  const rendered = await deps.renderHistoryPage(page.events)
  const footer = page.hasMore === true
    ? `(还有更早内容；用 before_seq=${page.oldestSeq ?? '?'} 继续向前翻页)`
    : '(已是日志开头)'
  return ok(rendered.trim() === '' ? `(本页无可投影事件) ${footer}` : `${rendered}\n${footer}`)
}

/**
 * spill_expand 实现。
 */
async function toolSpillExpand(deps, args) {
  const ref = String(args.ref ?? '')
  if (ref.trim() === '') return fail('ref 不能为空')
  const result = await deps.spill.expand(
    ref,
    clampInt(args.offset_line, 1, Number.MAX_SAFE_INTEGER, 1),
    clampInt(args.max_lines, 1, 2_000, 400),
  )
  if (!result.ok) return fail(result.reason)
  const body = result
  // 下一窗口起点 = 当前起点 + 实际返回行数。
  const linesShown = body.text.length === 0 ? 0 : body.text.split('\n').length
  const nav = body.hasMore
    ? `（未完，用 offset_line=${body.offsetLine + linesShown} 继续）`
    : `（全部 ${body.totalLines} 行已到尾）`
  return ok(`${nav}\n${body.text}`)
}

/**
 * session_usage_report 实现：扫描活动窗口条目开头的 [#seq usage] 标注并聚合。
 * 数值来自主会话日志的 usage 字段（投影时前置标注），是精确值而非估算。
 */
function toolUsageReport(deps) {
  const window = typeof deps.usageWindow === 'function' ? (deps.usageWindow() ?? []) : []
  if (!Array.isArray(window)) return fail('活动窗口不可用')
  /** 解析 "in=1200 out=340" 形态的键值对。 */
  const parsePairs = (raw) => {
    const out = {}
    for (const m of raw.matchAll(/(\w+)=([\w.\-]+)/g)) out[m[1]] = Number(m[2])
    return out
  }
  const totals = { in: 0, out: 0, cr: 0, cw: 0, rt: 0 }
  const models = new Set()
  const turns = new Set()
  let tagged = 0
  for (const entry of window) {
    if (entry?.kind === 'note') {
      const t = /^— turn (\d+) start/.exec(String(entry.text ?? ''))
      if (t !== null) turns.add(t[1])
      continue
    }
    const match = /^\[#(\d+) usage\]([^\n]*)/.exec(String(entry?.text ?? ''))
    if (match === null) continue
    tagged += 1
    const pairs = parsePairs(match[2])
    totals.in += pairs.in || 0
    totals.out += pairs.out || 0
    totals.cr += pairs.cr || 0
    totals.cw += pairs.cw || 0
    totals.rt += pairs.rt || 0
    if (typeof pairs.model === 'number' || typeof pairs.model === 'string') models.add(pairs.model)
  }
  if (tagged === 0) {
    return ok('活动窗口内没有可聚合的 usage 标注。更早的消息可用 session_history_page 翻页查看（每条助手消息开头带 [#seq usage] 精确数值）。')
  }
  const denom = totals.in + totals.cr
  const hitPct = denom > 0 ? Math.round((totals.cr / denom) * 100) : null
  const lines = [
    `窗口内精确账单（来自日志 usage 字段，非估算）：`,
    `- in 合计 ${totals.in} · out 合计 ${totals.out}`,
    `- 缓存读 合计 ${totals.cr} · 缓存写 合计 ${totals.cw}${totals.rt > 0 ? ` · 推理 合计 ${totals.rt}` : ''}`,
    hitPct !== null ? `- 缓存命中率约 ${hitPct}%（cr / (in + cr)）` : null,
    `- 带数值消息 ${tagged} 条 · turn 分段 ${turns.size} 段`,
    models.size > 0 ? `- 涉及模型：${[...models].join(', ')}` : null,
    '（更早日志可继续用 session_history_page 向前翻页核对）',
  ]
  return ok(lines.filter((line) => line !== null).join('\n'))
}

/**
 * 整数参数钳制。
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 */
function clampInt(value, min, max, fallback) {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback
  return Math.min(max, Math.max(min, n))
}
