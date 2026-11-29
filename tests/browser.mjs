import { request, chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { requestMetrics } from './request-metrics.mjs'

export const fixtureId = 'session-00000000-0000-4000-8000-000000000041'

export async function launchToken(log) {
  const raw = await readFile(log)
  const text = raw[0] === 255 && raw[1] === 254 ? raw.toString('utf16le') : raw.toString()
  return [...text.matchAll(/https?:\/\/[^\s/]+\/\?token=([A-Za-z0-9_-]+)/g)].at(-1)?.[1]
}

export async function inspectHistory({ origin, token, sid, requireRecent, edge = false, step = () => {} }, expect) {
  step('browser-authentication')
  const auth = await request.newContext({ baseURL: origin })
  let browser
  try {
    const login = await auth.get('/?token=' + encodeURIComponent(token), { timeout: 25000 })
    if (!login.ok()) throw new Error('Launch authentication failed')
    step('browser-launch')
    browser = await chromium.launch(edge ? { channel: 'msedge' } : {})
    const context = await browser.newContext({ storageState: await auth.storageState() })
    const page = await context.newPage()
    await page.addInitScript(() => performance.setResourceTimingBufferSize(3000))
    const preview = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /Preview Notice|预览提示|预览公告/ }) })
    const proceed = preview.getByRole('button', { name: /Continue|继续/ })
    await page.addLocatorHandler(proceed, button => button.click(), { times: 1 })
    const list = []
    const history = []
    const requests = new Map()
    const pageRequests = new Map()
    const pending = new Map()
    const idleStreams = new Set()
    const metrics = requestMetrics(origin)
    page.on('request', req => {
      metrics.start(req, performance.now())
      const url = new URL(req.url())
      const path = url.pathname
      if (url.origin === origin) pending.set(req, { path: path.startsWith('/api/') ? path : req.resourceType(),
        started: performance.now() })
      if (url.origin === origin && ['/api/dsh-mcp/events', '/api/dsh-witness/stream'].includes(path)) idleStreams.add(path)
      if (!['/api/session/list', '/api/session/page', '/api/session/events'].includes(path) || req.method() !== 'POST') return
      try {
        const args = req.postDataJSON()?.payload?.args
        if (path.endsWith('/list')) requests.set(req, { ms: performance.now(), cursor: args?._request?.cursor ?? null })
        else if (args?.request?.address?.sessionId === sid) {
          const before = args.request.beforeSeq ?? null
          const entry = { before, path, requested: performance.now() }
          pageRequests.set(req, entry)
          if (Number.isInteger(before)) history.push(before)
        }
      } catch {}
    })
    page.on('response', response => {
      metrics.headers(response.request())
      const entry = pageRequests.get(response.request())
      if (!entry) return
      entry.httpStatus = response.status()
      entry.responseMs = Math.round(performance.now() - entry.requested)
      const server = response.headers()['server-timing']?.match(/\bharness;dur=(\d+)/)?.[1]
      if (server !== undefined) entry.serverMs = Number(server)
      if (entry.path.endsWith('/page')) {
        void response.json().then(({ result }) => {
          entry.ok = result?.ok
          if (result?.ok) {
            const records = result.value.records
            entry.records = records?.length
            entry.first = records?.[0]?.event?.seq
            entry.hasMore = result.value.hasMore
          } else entry.error = result?.error?.code
        }).catch(() => {})
      }
    })
    page.on('requestfailed', req => {
      metrics.finish(req, performance.now(), true)
      pending.delete(req)
      const entry = pageRequests.get(req)
      if (entry) entry.failed = true
    })
    page.on('requestfinished', req => {
      metrics.finish(req, performance.now())
      pending.delete(req)
      const stat = requests.get(req)
      if (stat) list.push({ cursor: stat.cursor, ms: Math.round(performance.now() - stat.ms) })
      const entry = pageRequests.get(req)
      if (entry) {
        const { requestStart, responseEnd } = req.timing()
        entry.queuedMs = Math.round(requestStart)
        entry.totalMs = Math.round(responseEnd)
      }
    })
    const start = performance.now()
    step('browser-navigation')
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 35000 })
    step('sidebar-header')
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 40000 })
    step('sidebar-gtep-row')
    const row = page.locator(`[data-row-key="session:${sid}"]`)
    try {
      await expect.poll(async () => {
        if (await row.isVisible()) return true
        await page.evaluate(() => {
          const groups = [...document.querySelectorAll('[data-row-key^="workspace:"]')]
          const candidates = groups.filter(n => /gtep/i.test(n.innerText + n.dataset.rowKey))
          for (const group of candidates.length ? candidates : groups) {
            if (group.getAttribute('aria-expanded') === 'false') group.click()
            else [...document.querySelectorAll('button[data-row-key^="overflow:"][aria-expanded="false"]')]
              .find(n => n.dataset.rowKey === 'overflow:' + group.dataset.rowKey.slice('workspace:'.length))?.click()
          }
        })
        return false
      }, { timeout: 38000, message: 'GTEP row loaded through the sidebar' }).toBe(true)
    } catch {
      const counts = await page.evaluate(() => ({
        workspaces: document.querySelectorAll('[data-row-key^="workspace:"]').length,
        sessions: document.querySelectorAll('[data-row-key^="session:"]').length,
        overflow: document.querySelectorAll('[data-row-key^="overflow:"]').length,
      }))
      const stats = list.map(({ cursor, ms }) => ({ recent: cursor === 'sidebar:recent', ms }))
      const pendingStats = [...pending.values()].filter(({ path }) => ['/api/session/list','/api/session/page','/api/session/events'].includes(path)).map(({path,started}) => ({path,ms:Math.round(performance.now()-started)}))
      throw new Error('Sidebar session unavailable ' + JSON.stringify({ counts, list: stats, pending: pendingStats, network: metrics.snapshot(performance.now()) }))
    }
    const sidebarMs = Math.round(performance.now() - start)
    const clicked = performance.now()
    step('open-gtep-click')
    await row.click({ timeout: 12000 })
    step('open-gtep-selected')
    await expect(row).toHaveAttribute('aria-selected', 'true')
    const flow = page.locator('[data-chat-flow]')
    const seats = flow.locator('[data-chat-node-key]')
  step('open-gtep-first-render')
  try {
    await seats.first().waitFor({ timeout: 90000, state: 'attached' })
  } catch {
    const network = metrics.snapshot(performance.now())
    const pendingStats = [...pending.values()].filter(({ path }) => ['/api/session/list', '/api/session/page', '/api/session/events'].includes(path))
      .slice(0, 16).map(({ path, started }) => ({ path, ms: Math.round(performance.now() - started) }))
    const selected = await row.getAttribute('aria-selected', { timeout: 500 }).catch(() => null)
    const flowCount = await flow.count().catch(() => -1)
    throw new Error('GTEP first render unavailable ' + JSON.stringify({ selected, flowCount, network, pending: pendingStats }))
  }
    const openMs = Math.round(performance.now() - clicked)
    const snapshots = []
    async function snapshot() {
      return { nodes: await seats.count(), markdown: await flow.locator('strong,em,blockquote,h1,h2,h3').count(),
        tables: await flow.locator('table').count(), code: await flow.locator('pre code').count(),
        tools: await flow.locator('[data-chat-flow-kind="tool-call"]').count() }
    }
    snapshots.push(await snapshot())
    for (let i = 0; i < 3; i++) {
      step(`history-page-${i + 1}`)
      const button = flow.locator('[data-chat-history="idle"] button:not(:disabled)')
      await button.waitFor({ timeout: 15000, state: 'attached' })
      const count = await seats.count()
      const ranges = new Set(history).size
      await button.evaluate(element => element.click())
      try {
        await expect.poll(async () => new Set(history).size > ranges && await seats.count() > count,
          { timeout: 22000, message: 'Older history was prepended' }).toBe(true)
        await expect(row).toHaveAttribute('aria-selected', 'true')
      } catch {
        const state = await flow.locator('[data-chat-history]').getAttribute('data-chat-history', { timeout: 500 }).catch(() => null)
        const selected = await row.getAttribute('aria-selected', { timeout: 500 }).catch(() => null)
        throw new Error('History page did not append ' + JSON.stringify({ page: i + 1, previous: snapshots.at(-1).nodes,
          nodes: await seats.count(), state, selected, requests: [...pageRequests.values()].slice(-8),
          network: metrics.snapshot(performance.now()), pending: [...pending.values()].slice(0, 16).map(({ path, started }) => ({ path, ms: Math.round(performance.now() - started) })) }))
      }
      snapshots.push(await snapshot())
    }
    const olderRanges = [...new Set(history)]
    step('native-rendering')
    expect(olderRanges.length).toBeGreaterThanOrEqual(3)
    expect(olderRanges.every((before, i) => i === 0 || before < olderRanges[i - 1]),
      'Each history request moved further back').toBe(true)
    for (const field of ['markdown', 'tables', 'code', 'tools']) expect(snapshots.some(s => s[field] > 0), field).toBe(true)
    await expect(page.locator('[data-session-archive]')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('256 MiB replay budget')
    const timing = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource');
      return { assetRequests: resources.filter(row => row.initiatorType === 'script').length, requests: resources.filter(row => new URL(row.name).pathname === '/api/session/list').map(row => ({
        startedAt: Math.round(performance.timeOrigin + row.startTime), queuedMs: Math.round(row.requestStart - row.startTime),
        responseMs: Math.round(row.responseStart - row.requestStart), downloadMs: Math.round(row.responseEnd - row.responseStart),
        totalMs: Math.round(row.duration), server: row.serverTiming.map(entry => [entry.name, entry.duration]),
      })) }
    })
    if (requireRecent) {
      step('sidebar-duration')
      const recent = list.filter(t => t.cursor === 'sidebar:recent')
      expect(recent.length, 'The browser used the recent-session RPC').toBeGreaterThan(0)
      expect(Math.max(...recent.map(item => item.ms)), 'Recent-session RPC duration in the browser ' + JSON.stringify(timing)).toBeLessThan(12000)
      expect(sidebarMs, 'GTEP is available in the sidebar after a cold navigation').toBeLessThan(35000)
      expect([...idleStreams], 'An unopened plugin panel does not occupy an HTTP stream').toEqual([])
    }
    expect(list.length).toBeGreaterThan(0)
    return { sidebarMs, openMs, list, timing, network: metrics.snapshot(performance.now()), historyPages: snapshots, olderRanges: olderRanges.length,
      pageRequests: [...pageRequests.values()].filter(entry => entry.before !== null) }
  } finally {
    if (browser) await browser.close()
    await auth.dispose()
  }
}
