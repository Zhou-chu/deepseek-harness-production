/**
 * @linxin666/dsh-witness — HTTP 路由（挂在宿主 webServer 上）。
 *
 * 路由面刻意保持极小且只读语义：
 *   GET  /api/dsh-witness/state   状态快照
 *   POST /api/dsh-witness/ask     提问或斜杠命令（只写 witness 自有状态）
 *   POST /api/dsh-witness/cancel  取消进行中的任务
 *   POST /api/dsh-witness/edit-from 从指定消息截断 witness 对话（编辑重发用）
 *   GET  /api/dsh-witness/stream  SSE 事件流
 *
 * 访问边界沿用 task-board 的成熟做法：回环 socket + 浏览器同源标记。
 * 没有任何路由能触达项目文件写操作或主会话数据变更。
 */

/**
 * @typedef {import('node:http').IncomingMessage} IncomingMessage
 * @typedef {import('node:http').ServerResponse} ServerResponse
 */

import { WITNESS_API } from './protocol.js'

/**
 * JSON 响应助手。
 * @param {ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

/**
 * 读取并解析 JSON 请求体（限制大小防滥用）。
 * @param {IncomingMessage} req
 * @param {number} limitBytes
 * @returns {Promise<unknown>}
 */
function readJsonBody(req, limitBytes) {
  return new Promise((resolveBody, rejectBody) => {
    /** @type {Buffer[]} */
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limitBytes) {
        rejectBody(new Error('body-too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        rejectBody(new Error('invalid-json'))
      }
    })
    req.on('error', rejectBody)
  })
}

/**
 * 构建全部 witness 路由。
 *
 * @param {object} deps
 * @param {import('./service.js').WitnessHostService} deps.service 宿主服务实例。
 * @param {(req: IncomingMessage) => boolean} deps.trustedRequest 访问围栏判定。
 * @param {string} [deps.stateApi] 路由路径覆盖（测试用）。
 * @param {string} [deps.askApi]
 * @param {string} [deps.cancelApi]
 * @param {string} [deps.streamApi]
 * @returns {Array<{ kind: string, path: string, handler: (req: IncomingMessage, res: ServerResponse) => void }>}
 */
export function makeWitnessRoutes(deps) {
  const paths = {
    state: deps.stateApi ?? WITNESS_API.state,
    ask: deps.askApi ?? WITNESS_API.ask,
    cancel: deps.cancelApi ?? WITNESS_API.cancel,
    stream: deps.streamApi ?? WITNESS_API.stream,
    models: deps.modelsApi ?? WITNESS_API.models,
    editFrom: deps.editFromApi ?? WITNESS_API.editFrom,
  }
  const BODY_LIMIT = 256 * 1024

  /**
   * 统一围栏：非可信请求直接 403。
   * @param {IncomingMessage} req
   * @param {ServerResponse} res
   */
  const guard = (req, res) => {
    if (deps.trustedRequest(req)) return true
    json(res, 403, { ok: false, error: 'forbidden' })
    return false
  }

  const stateRoute = {
    kind: 'exact',
    path: paths.state,
    handler: (req, res) => {
      if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method-not-allowed' })
      if (!guard(req, res)) return
      const url = new URL(req.url ?? '/', 'http://localhost')
      const sessionId = url.searchParams.get('sessionId') ?? undefined
      deps.service.snapshot(sessionId === '' ? undefined : sessionId)
        .then((snapshot) => json(res, 200, { ok: true, ...snapshot }))
        .catch((error) => json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) }))
    },
  }

  const askRoute = {
    kind: 'exact',
    path: paths.ask,
    handler: (req, res) => {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method-not-allowed' })
      if (!guard(req, res)) return
      readJsonBody(req, BODY_LIMIT)
        .then((body) => {
          const payload = (body !== null && typeof body === 'object') ? body : {}
          return deps.service.ask({
            sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : undefined,
            cwd: typeof payload.cwd === 'string' ? payload.cwd : undefined,
            text: typeof payload.text === 'string' ? payload.text : '',
            model: (payload.model !== null && typeof payload.model === 'object') ? payload.model : undefined,
          })
        })
        .then((result) => json(res, result.ok ? 200 : result.code === 'busy' ? 409 : 400, result))
        .catch((error) => {
          const message = error instanceof Error ? error.message : String(error)
          const status = message === 'body-too-large' ? 413 : message === 'invalid-json' ? 400 : 500
          json(res, status, { ok: false, error: message })
        })
    },
  }

  const cancelRoute = {
    kind: 'exact',
    path: paths.cancel,
    handler: (req, res) => {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method-not-allowed' })
      if (!guard(req, res)) return
      readJsonBody(req, BODY_LIMIT)
        .then((body) => {
          const payload = (body !== null && typeof body === 'object') ? body : {}
          return deps.service.cancel({
            sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : undefined,
            jobId: typeof payload.jobId === 'string' ? payload.jobId : undefined,
          })
        })
        .then((result) => json(res, 200, result))
        .catch((error) => json(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) }))
    },
  }

  /** GET 模型目录（复用通用 llm 配置），供面板右下角模型选择控件。 */
  const modelsRoute = {
    kind: 'exact',
    path: paths.models,
    handler: (req, res) => {
      if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method-not-allowed' })
      if (!guard(req, res)) return
      deps.service.listModelCatalog()
        .then((catalog) => json(res, catalog.ok ? 200 : 503, catalog))
        .catch((error) => json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) }))
    },
  }

  /** POST 编辑重发：从指定消息起截断 witness 对话（含自身）。 */
  const editFromRoute = {
    kind: 'exact',
    path: paths.editFrom,
    handler: (req, res) => {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method-not-allowed' })
      if (!guard(req, res)) return
      readJsonBody(req, BODY_LIMIT)
        .then((body) => {
          const payload = (body !== null && typeof body === 'object') ? body : {}
          return Promise.resolve(deps.service.editChatFrom({
            sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : undefined,
            messageId: typeof payload.messageId === 'string' ? payload.messageId : undefined,
          }))
        })
        .then((result) => json(res, result.ok ? 200 : 400, result))
        .catch((error) => json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) }))
    },
  }

  const streamRoute = {
    kind: 'exact',
    path: paths.stream,
    handler: (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405)
        res.end()
        return
      }
      if (!guard(req, res)) return
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      })
      // 心跳防止中间层断开空闲连接。
      const heartbeat = setInterval(() => { res.write(': ping\n\n') }, 15_000)
      const unsubscribe = deps.service.subscribe((frame) => {
        try {
          res.write(`data: ${JSON.stringify(frame)}\n\n`)
        } catch {
          // 写失败由 close 清理。
        }
      })
      const close = () => {
        clearInterval(heartbeat)
        unsubscribe()
      }
      req.once('close', close)
      res.once('close', close)
      // 连接建立即发一帧 hello，客户端以此确认链路可用。
      res.write(`data: ${JSON.stringify({ kind: 'hello', at: Date.now() })}\n\n`)
    },
  }

  return [stateRoute, askRoute, cancelRoute, modelsRoute, editFromRoute, streamRoute]
}
