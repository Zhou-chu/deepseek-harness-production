/**
 * @linxin666/dsh-witness — Host 与 Client 共享的协议常量与纯函数。
 *
 * 约束：本文件必须保持零依赖、同构（Node 与浏览器都能加载）、只含可无损
 * JSON 序列化的数据形状。任何需要 Node API 或 DOM 的逻辑都不许进来。
 */

/** HTTP / SSE 路由前缀（挂在宿主 webServer 上）。 */
export const WITNESS_API_PREFIX = '/api/dsh-witness'

/** 全部路由路径一览（routes.js 按此注册，client.js 按此调用）。 */
export const WITNESS_API = {
  /** GET  ?sessionId=… → 该会话的 witness 状态快照；缺省 → 全部会话摘要。 */
  state: `${WITNESS_API_PREFIX}/state`,
  /** POST { sessionId, cwd?, text, model? } → { job }; 文本以 / 开头时按命令处理。 */
  ask: `${WITNESS_API_PREFIX}/ask`,
  /** GET → { providers:[{name,models:[…]}], default:{provider,model}|null }（复用通用 llm 配置）。 */
  models: `${WITNESS_API_PREFIX}/models`,
  /** POST { sessionId, jobId? } → 取消进行中的任务。 */
  cancel: `${WITNESS_API_PREFIX}/cancel`,
  /** POST { sessionId, messageId } → 从该消息起截断 witness 对话（含自身），用于编辑重发。 */
  editFrom: `${WITNESS_API_PREFIX}/edit-from`,
  /** GET  SSE：广播所有任务进度帧。 */
  stream: `${WITNESS_API_PREFIX}/stream`,
}

/** SSE 数据帧 kind 词表（client 按 kind 分发）。 */
export const STREAM_FRAME_KINDS = Object.freeze({
  /** 连接建立后的首次全量：{ states }。 */
  hello: 'hello',
  /** 任务状态变化：{ jobId, sessionId, status, note? }。 */
  job: 'job',
  /** 流式文本增量：{ jobId, text }。 */
  delta: 'delta',
  /** 流式思考增量：{ jobId, sessionId, text }（面板实时折叠展示，不入消息流）。 */
  reasoning: 'reasoning',
  /** 工具活动提示：{ jobId, label }（面板状态条展示，不入消息流）。 */
  activity: 'activity',
  /** 任务完成：{ jobId, message }。 */
  done: 'done',
  /** 任务失败：{ jobId, message }。 */
  failed: 'failed',
})

/** 任务状态词表。 */
export const JOB_STATUS = Object.freeze({
  queued: 'queued',
  running: 'running',
  done: 'done',
  failed: 'failed',
  cancelled: 'cancelled',
})

/** witness 支持的斜杠命令词表（作用域仅限 witness 自身）。 */
export const WITNESS_COMMANDS = Object.freeze({
  help: '/help',
  status: '/status',
  compact: '/compact',
  clear: '/clear',
})

/**
 * 解析用户输入是否为 witness 斜杠命令。
 * @param {string} text 原始输入。
 * @returns {{ isCommand: false } | { isCommand: true, name: string, arg: string }}
 */
export function parseWitnessCommand(text) {
  const raw = String(text ?? '').trim()
  if (!raw.startsWith('/')) return { isCommand: false }
  const spaceIndex = raw.indexOf(' ')
  const name = (spaceIndex === -1 ? raw : raw.slice(0, spaceIndex)).toLowerCase()
  const arg = spaceIndex === -1 ? '' : raw.slice(spaceIndex + 1).trim()
  for (const canonical of Object.values(WITNESS_COMMANDS)) {
    if (name === canonical) return { isCommand: true, name: canonical, arg }
  }
  return { isCommand: true, name, arg }
}

/**
 * 把任意错误收敛为一条安全的字符串消息（绝不回显堆栈到 UI）。
 * @param {unknown} error
 * @returns {string}
 */
export function errorText(error) {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return String(error ?? 'unknown error')
}

/**
 * 截断长文本并附省略标记（用于工具结果预览、时间线叶子等处）。
 * @param {string} text
 * @param {number} maxChars 上限（按 UTF-16 码元计）。
 * @returns {{ text: string, truncated: boolean }}
 */
export function clipText(text, maxChars) {
  const raw = String(text ?? '')
  if (raw.length <= maxChars) return { text: raw, truncated: false }
  return { text: `${raw.slice(0, Math.max(0, maxChars - 1))}…`, truncated: true }
}
