function category(req, origin) {
  const url = new URL(req.url())
  if (url.origin !== origin) return null
  const type = req.resourceType()
  if (type === 'eventsource') return 'stream'
  if (['/api/session/list', '/api/session/page', '/api/session/events'].includes(url.pathname)) return 'history'
  if (url.pathname.startsWith('/api/')) return 'rpc'
  return ['script', 'stylesheet', 'image', 'font', 'document'].includes(type) ? type : 'other'
}
// Fixed, low-cardinality groups: never emit the actual request path.
const families = new Set(['session', 'workspace', 'settings', 'model', 'provider', 'plugin', 'dsh-mcp', 'dsh-witness', 'subscription', 'quota', 'jobs'])
function rpcFamily(req, origin) {
  const url = new URL(req.url())
  if (url.origin !== origin || !url.pathname.startsWith('/api/')) return null
  const prefix = url.pathname.split('/')[2]
  return families.has(prefix) ? prefix : 'other-api'
}
const counters = () => ({ started: 0, finished: 0, failed: 0, pending: 0, awaitingHeaders: 0, maxPendingMs: 0, maxQueueMs: 0, maxResponseMs: 0, maxDownloadMs: 0 })
function duration(a, b) { return Number.isFinite(a) && Number.isFinite(b) && b >= a && a >= 0 ? Math.round(b - a) : 0 }
export function requestMetrics(origin) {
  const groups = new Map(), rpcGroups = new Map(), pending = new Map()
  return {
    start(req, now) {
      const key = category(req, origin)
      if (!key || pending.has(req)) return
      if (!groups.has(key)) groups.set(key, counters())
      groups.get(key).started++
      const family = rpcFamily(req, origin)
      if (family) {
        if (!rpcGroups.has(family)) rpcGroups.set(family, counters())
        rpcGroups.get(family).started++
      }
      pending.set(req, { key, family, now, headers: false })
    },
    headers(req) { const row = pending.get(req); if (row) row.headers = true },
    finish(req, now, failed = false) {
      const row = pending.get(req)
      if (!row) return
      pending.delete(req)
      const targets = [groups.get(row.key)]
      if (row.family) targets.push(rpcGroups.get(row.family))
      for (const stats of targets) {
        if (failed) { stats.failed++; continue }
        stats.finished++
        const { requestStart, responseStart, responseEnd } = req.timing()
        stats.maxQueueMs = Math.max(stats.maxQueueMs, duration(0, requestStart))
        stats.maxResponseMs = Math.max(stats.maxResponseMs, duration(requestStart, responseStart))
        stats.maxDownloadMs = Math.max(stats.maxDownloadMs, duration(responseStart, responseEnd))
      }
    },
    snapshot(now) {
      const result = Object.fromEntries([...groups].map(([key, stats]) => [key, { ...stats }]))
      for (const row of pending.values()) {
        const stats = result[row.key]
        stats.pending++
        stats.awaitingHeaders += Number(!row.headers)
        stats.maxPendingMs = Math.max(stats.maxPendingMs, duration(row.now, now))
      }
      return result
    },
    snapshotFamilies(now) {
      const result = Object.fromEntries([...rpcGroups].map(([key, stats]) => [key, { ...stats }]))
      for (const row of pending.values()) {
        if (!row.family) continue
        const stats = result[row.family]
        stats.pending++
        stats.awaitingHeaders += Number(!row.headers)
        stats.maxPendingMs = Math.max(stats.maxPendingMs, duration(row.now, now))
      }
      return result
    },
  }
}

// Keep only aggregate timing and result shape. Never include addresses, URLs,
// cursor/sequence values, response text or arbitrary server error strings.
export function historyRequestSummary(entries, now) {
  const paths = ['/api/session/page', '/api/session/events']
  return Array.from(entries).filter(row => paths.includes(row.path)).slice(-8).map(row => {
    const data = { kind: row.path.endsWith('/page') ? 'page' : 'events', older: Number.isInteger(row.before),
      elapsedMs: duration(row.requested, now) }
    for (const key of ['httpStatus', 'responseMs', 'serverMs', 'queuedMs', 'totalMs', 'records']) {
      if (Number.isFinite(row[key]) && row[key] >= 0) data[key] = Math.round(row[key])
    }
    for (const key of ['ok', 'hasMore', 'failed']) {
      if (typeof row[key] === 'boolean') data[key] = row[key]
    }
    return data
  })
}
