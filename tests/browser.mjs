import { request, chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'

export const fixtureId = 'session-00000000-0000-4000-8000-000000000041'

export async function launchToken(log) {
  const raw = await readFile(log)
  const text = raw[0] === 255 && raw[1] === 254 ? raw.toString('utf16le') : raw.toString()
  return [...text.matchAll(/https?:\/\/[^\s/]+\/\?token=([A-Za-z0-9_-]+)/g)].at(-1)?.[1]
}

export async function inspectHistory({ origin, token, sid, requireRecent, production = false }, expect) {
  const auth = await request.newContext({ baseURL: origin })
  let browser
  try {
    const login = await auth.get('/?token=' + encodeURIComponent(token), { timeout: 25000 })
    if (!login.ok()) throw new Error('Launch authentication failed')
    browser = await chromium.launch(production ? { channel: 'msedge' } : {})
    const context = await browser.newContext({ storageState: await auth.storageState() })
    const page = await context.newPage()
    await page.addInitScript(() => performance.setResourceTimingBufferSize(3000))
    const preview = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /Preview Notice|预览提示|预览公告/ }) })
    const proceed = preview.getByRole('button', { name: /Continue|继续/ })
    await page.addLocatorHandler(proceed, button => button.click(), { times: 1 })
    const list = []
    const history = []
    const requests = new Map()
    page.on('request', req => {
      const path = new URL(req.url()).pathname
      if (!['/api/session/list', '/api/session/page', '/api/session/events'].includes(path) || req.method() !== 'POST') return
      try {
        const args = req.postDataJSON()?.payload?.args
        if (path.endsWith('/list')) requests.set(req, { ms: performance.now(), cursor: args?._request?.cursor ?? null })
        else if (args?.request?.address?.sessionId === sid && Number.isInteger(args?.request?.beforeSeq)) history.push(args.request.beforeSeq)
      } catch {}
    })
    page.on('requestfinished', req => {
      const stat = requests.get(req)
      if (stat) list.push({ cursor: stat.cursor, ms: Math.round(performance.now() - stat.ms) })
    })
    const start = performance.now()
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 35000 })
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 40000 })
    const row = page.locator(`[data-row-key="session:${sid}"]`)
    await expect.poll(async () => {
      if (await row.count()) return true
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
    const sidebarMs = Math.round(performance.now() - start)
    const clicked = performance.now()
    await row.click({ timeout: 12000 })
    const flow = page.locator('[data-chat-flow]')
    const seats = flow.locator('[data-chat-node-key]')
    await seats.first().waitFor({ timeout: 25000, state: 'attached' })
    const openMs = Math.round(performance.now() - clicked)
    const snapshots = []
    async function snapshot() {
      return { nodes: await seats.count(), markdown: await flow.locator('strong,em,blockquote,h1,h2,h3').count(),
        tables: await flow.locator('table').count(), code: await flow.locator('pre code').count(),
        tools: await flow.locator('[data-chat-flow-kind="tool-call"]').count() }
    }
    snapshots.push(await snapshot())
    for (let i = 0; i < 3; i++) {
      const button = flow.locator('[data-chat-history="idle"] button:not(:disabled)')
      await button.waitFor({ timeout: 15000, state: 'attached' })
      const count = snapshots.at(-1).nodes
      await button.evaluate(element => element.click())
      await expect.poll(() => seats.count(), { timeout: 22000, message: 'Older history was prepended' }).toBeGreaterThan(count)
      snapshots.push(await snapshot())
    }
    expect(new Set(history).size).toBeGreaterThanOrEqual(3)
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
      const recent = list.filter(t => t.cursor === 'sidebar:recent')
      expect(recent.length, 'The browser used the recent-session RPC').toBeGreaterThan(0)
      expect(Math.max(...recent.map(item => item.ms)), 'Recent-session RPC duration in the browser ' + JSON.stringify(timing)).toBeLessThan(12000)
      expect(sidebarMs, 'GTEP is available in the sidebar after a cold navigation').toBeLessThan(35000)
    }
    expect(list.length).toBeGreaterThan(0)
    return { sidebarMs, openMs, list, timing, historyPages: snapshots, olderRanges: new Set(history).size }
  } finally {
    if (browser) await browser.close()
    await auth.dispose()
  }
}
