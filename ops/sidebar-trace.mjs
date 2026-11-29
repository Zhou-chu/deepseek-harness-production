import { registerHooks } from 'node:module'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { Socket } from 'node:net'

const socketConnect = Socket.prototype.connect
Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0]
  const host = typeof first === 'object' ? first.host : typeof args[1] === 'string' ? args[1] : undefined
  if (host && !['127.0.0.1', '::1', 'localhost', '[::1]'].includes(host)) {
    this.destroy(Object.assign(new Error('External network is disabled in the rehearsal'), { code: 'ENETUNREACH' }))
    return this
  }
  return socketConnect.apply(this, args)
}

const key = Symbol.for('dsh.sidebar.rehearsal')
const trace = (phase, fields = {}) => console.error(JSON.stringify({ phase, ms: Math.round(performance.now()), utcMs: Date.now(), ...fields }))
const measurements = new Map()
globalThis[key] = { trace, wrap(type, names) {
  for (const name of names) {
    const old = type.prototype[name]
    if (typeof old !== 'function') continue
    const k = `${type.name}.${name}`
    const m = { started: 0, finished: 0, error: 0, maxMs: 0 }
    measurements.set(k, m)
    type.prototype[name] = function (...args) {
      m.started++
      if (name === 'listSessions' && m.started <= 6) {
        const stack = new Error().stack.split('\n').slice(2, 12)
        trace('full-corpus-request', { callers: stack.map(line => line.trim().replace(/^.*?node_modules\//, '')) })
      }
      const start = performance.now()
      const done = (error) => {
        m.finished++
        m.error += Number(error)
        m.maxMs = Math.max(m.maxMs, Math.round(performance.now() - start))
      }
      try {
        const value = old.apply(this, args)
        if (value && typeof value.then === 'function') {
          return value.then(result => { done(false); return result }, error => { done(true); throw error })
        }
        done(false)
        return value
      } catch (error) { done(true); throw error }
    }
  }
} }
const loop = monitorEventLoopDelay({ resolution: 30 })
loop.enable()
setInterval(() => {
  if (measurements.size) trace('metrics', { loopMs: Math.round(loop.max / 1e6), methods: Object.fromEntries(measurements) })
  loop.reset()
}, 1750).unref()

const configs = {
  'dsh-api-session-controller': ['ApiSessionList', ['list', 'summarizeCold', 'projectionsFor']],
  'dsh-session-query': ['SessionCorpus', ['listSessions', 'listSidebarSessions', 'mergeSessionRecords']],
  'dsh-session-persistence-jsonl': ['JsonlSessionPersistence', ['list', 'listSidebar', 'listArtifacts', 'listGenerations',
    'mapSessionDirectories', 'checkRootEncoding', 'historicalCorpusRevision', 'stat', 'findLog', 'readGenerationHeader', 'readFirstZstdLine',
    'rememberSidebarCatalog', 'readSidebarCatalog']],
}
const callTrace = `globalThis[Symbol.for('dsh.sidebar.rehearsal')].trace`
const historyTrace = `['session/list', 'session/page'].includes(endpoint)`

registerHooks({
  load(url, context, nextLoad) {
    const out = nextLoad(url, context)
    const match = /\/@deepseek-ai\/(dsh-[^/]+)\/lib\/(index\.js|native-history-page\.mjs|browser-model-catalog\.mjs)$/.exec(url)
      ?? /\/(\.native-history)\/[^/]+\/plugin\/(archive-reader\.mjs)$/.exec(url)
    if (!match || out.source == null) return out
    const name = match[1]
    if (!(name in configs) && !['dsh-client-connection', 'dsh-api-gateway', '.native-history'].includes(name)) return out
    let body = Buffer.from(out.source).toString('utf8')
    if (match[2] === 'browser-model-catalog.mjs') {
      if (process.env.DSH_REHEARSAL_SLOW_MODEL === '1') {
        body = body.replace('return read(registry.listProviders(), load, defaultSelection);', `
          const slow = { id: 'rehearsal-slow-model', name: 'Rehearsal slow model' };
          return read([...registry.listProviders(), slow], provider => provider === slow ? new Promise(() => {}) : load(provider), defaultSelection);
        `)
      }
    } else if (match[2] === 'native-history-page.mjs' || match[2] === 'archive-reader.mjs') {
      body = body.replace('const metadata = await ctx.get', `${callTrace}('archive-start', { before: request.beforeSeq ?? null });\nconst metadata = await ctx.get`)
        .replace('const witness = await stat(', `${callTrace}('archive-metadata', { before: request.beforeSeq ?? null });\nconst witness = await stat(`)
        .replace('const lines = raw.toString', `${callTrace}('archive-block', { before: request.beforeSeq ?? null });\nconst lines = raw.toString`)
    } else if (name === 'dsh-client-connection') {
      body = body.replace('const result = await handler(endpoint, message.payload, request.signal, peer);\n\t\t\t\treturn fullResponse(message.rpcId, result);',
        `const startedAt = performance.now();\nif (${historyTrace}) ${callTrace}('http-arrived', {endpoint, caller:peer.principal.kind});\nconst result = await handler(endpoint, message.payload, request.signal, peer);\nif (${historyTrace}) ${callTrace}('http-encoded', {endpoint});\nconst response = fullResponse(message.rpcId, result);\nif (${historyTrace}) { ${callTrace}('http-response', {endpoint}); response.headers.set('Server-Timing', 'harness;dur=' + Math.round(performance.now() - startedAt)); }\nreturn response;`)
    } else if (name === 'dsh-api-gateway') {
      body = body.replace('return encodeRpcResult(await this.invokePrepared(prepared), prepared.descriptor.result);',
        `if (${historyTrace}) ${callTrace}('gateway-prepared', {endpoint});\nconst value = await this.invokePrepared(prepared);\nif (${historyTrace}) ${callTrace}('gateway-invoked', {endpoint});\nreturn encodeRpcResult(value, prepared.descriptor.result);`)
    } else {
      const [type, methods] = configs[name]
      if (name === 'dsh-api-session-controller') body = body.replace('async list(_request, signal) {',
        `async list(_request, signal) { ${callTrace}('controller-list', {recent:_request?.cursor === 'sidebar:recent'});`)
      body += `\n;globalThis[Symbol.for('dsh.sidebar.rehearsal')].wrap(${type},${JSON.stringify(methods)});`
    }
    return { ...out, source: body }
  },
})
