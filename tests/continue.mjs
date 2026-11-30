import { chromium, request } from '@playwright/test'

const ARCHIVE_BUTTON = '#gtep-continue-button'
const ARCHIVE_BANNER = '#gtep-continue-banner'
const ARCHIVE_OVERLAY = '#gtep-continue-overlay'
const CURRENT_KEY = 'dsh.sessions.current'

const selected = page => page.evaluate(() => document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
  ?.dataset.rowKey?.slice('session:'.length) || '')
const composerText = page => page.evaluate(() => document.querySelector('[data-composer-input="true"]')?.innerText || '')

async function waitForPendingClear(page, expect) {
  const deadline = Date.now() + 60000
  let state
  while (Date.now() < deadline) {
    state = await page.evaluate(key => ({
      current: localStorage.getItem(key),
      pending: sessionStorage.getItem('gtep-continue-pending-v1'),
      resume: document.documentElement.dataset.gtepResume || '',
      overlay: !!document.getElementById('gtep-continue-overlay'),
      banner: document.getElementById('gtep-continue-banner')?.innerText || '',
      selected: document.querySelector('[data-row-key^="session:"][aria-selected="true"]')?.dataset.rowKey || '',
      title: document.title,
    }), CURRENT_KEY)
    if (!state.pending) return state
    await page.waitForTimeout(250)
  }
  throw new Error('continuation pending marker did not clear: ' + JSON.stringify(state))
}

async function dismissPreview(page, expect) {
  const dialog = page.getByRole('dialog').filter({ hasText: /预览|Preview/ }).first()
  if (!(await dialog.count())) return
  const buttons = dialog.locator('button')
  if (!(await buttons.count())) return
  await buttons.last().click({ timeout: 5000 }).catch(() => {})
  await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
}

async function openArchive(page, expect, sid) {
  const row = page.locator(`[data-row-key="session:${sid}"]`)
  await expect.poll(async () => {
    if (await row.isVisible()) return true
    await page.evaluate(() => {
      const groups = [...document.querySelectorAll('[data-row-key^="workspace:"]')]
      const candidates = groups.filter(node => /gtep/i.test(node.innerText + node.dataset.rowKey))
      for (const group of candidates.length ? candidates : groups) {
        if (group.getAttribute('aria-expanded') === 'false') group.click()
        else [...document.querySelectorAll('button[data-row-key^="overflow:"][aria-expanded="false"]')]
          .find(node => node.dataset.rowKey === 'overflow:' + group.dataset.rowKey.slice('workspace:'.length))?.click()
      }
    })
    return false
  }, { timeout: 60000, message: 'archive row is available in the sidebar' }).toBe(true)
  await row.click()
  await expect(row).toHaveAttribute('aria-selected', 'true', { timeout: 15000 })
  await page.locator('[data-chat-flow]').first().waitFor({ timeout: 60000 })
  await expect(page.locator(ARCHIVE_BUTTON)).toBeVisible({ timeout: 15000 })
}

export async function inspectContinue({ origin, token, sid, edge = process.platform === 'win32', scriptPath, primaryOnly = false, step = () => {} }, expect) {
  const auth = await request.newContext({ baseURL: origin })
  let browser
  try {
    step('continue-authentication')
    const login = await auth.get('/?token=' + encodeURIComponent(token), { timeout: 25000 })
    if (!login.ok()) throw new Error('Continuation authentication failed: ' + login.status())
    step('continue-browser-launch')
    browser = await chromium.launch(edge ? { channel: 'msedge' } : {})
    const context = await browser.newContext({ storageState: await auth.storageState(), viewport: { width: 1440, height: 900 } })
    if (scriptPath) await context.addInitScript({ path: scriptPath })
    const page = await context.newPage()
    const preview = page.getByRole('dialog').filter({ hasText: /预览|Preview/ })
    await page.addLocatorHandler(preview.locator('button').last(), button => button.click(), { times: 8 })
    const consoleErrors = []
    const pageErrors = []
    const promptResponses = []
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 500)) })
    page.on('pageerror', error => pageErrors.push(String(error).slice(0, 800)))
    page.on('response', async response => {
      if (new URL(response.url()).pathname !== '/api/session/prompt') return
      try { promptResponses.push((await response.text()).slice(0, 1200)) } catch {}
    })

    step('continue-open-archive')
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 60000 })
    await dismissPreview(page, expect)
    await openArchive(page, expect, sid)

    step('continue-direct')
    const firstDraft = `继续验收草稿 ${Date.now()}`
    const input = page.locator('[data-composer-input="true"]').last()
    await input.click()
    await input.fill(firstDraft)
    const fork = page.waitForResponse(response => new URL(response.url()).pathname === '/api/session/fork', { timeout: 60000 })
    const reload = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame(), timeout: 60000 })
    await page.locator(ARCHIVE_BUTTON).click()
    const forkResponse = await fork
    const forkBody = await forkResponse.json()
    if (!forkBody?.result?.ok) throw new Error('Continuation fork failed: ' + JSON.stringify(forkBody))
    const firstChild = forkBody.result.value.sessionId
    await reload
    await page.waitForLoadState('domcontentloaded', { timeout: 60000 })
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 60000 })
    await expect(page.locator(ARCHIVE_OVERLAY)).toHaveCount(0, { timeout: 60000 })
    await expect.poll(() => selected(page), { timeout: 30000 }).toBe(firstChild)
    await expect.poll(() => composerText(page), { timeout: 30000 }).toBe(firstDraft)
    await expect(page.locator(ARCHIVE_BUTTON)).toBeHidden({ timeout: 15000 })
    const firstStorage = await waitForPendingClear(page, expect)
    if (!firstStorage.current?.includes(firstChild)) throw new Error('current session pointer was not moved')
    await input.focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => promptResponses.some(body => body.includes('"accepted":true')), { timeout: 30000 }).toBe(true)
    await page.waitForTimeout(2500)
    const firstBody = await page.locator('body').innerText()
    if (/developer\/message|ARCHIVE_READ_ONLY/.test(firstBody)) throw new Error('continued turn was rejected: ' + firstBody.slice(0, 1600))
    await page.evaluate(async sessionId => {
      await fetch('/api/session/cancel', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId: crypto.randomUUID(), method: 'session/cancel', payload: { args: { request: { sessionId } } } }),
      })
    }, firstChild)
    const relevantConsoleErrors = () => consoleErrors.filter(text => /gtep|continuation|session\/fork/i.test(text))
    if (primaryOnly) {
      if (relevantConsoleErrors().length || pageErrors.length) {
        throw new Error('Browser errors during continuation: ' + JSON.stringify({ consoleErrors, pageErrors }))
      }
      return { firstChild, firstDraft, promptAccepted: true, firstStorage, consoleErrors, pageErrors }
    }

    step('continue-toast')
    const archiveRow = page.locator(`[data-row-key="session:${sid}"]`)
    await archiveRow.click()
    await expect(archiveRow).toHaveAttribute('aria-selected', 'true', { timeout: 15000 })
    await expect(page.locator(ARCHIVE_BUTTON)).toBeVisible({ timeout: 30000 })
    await page.waitForTimeout(500)
    const secondDraft = `发送受阻后继续 ${Date.now()}`
    const secondInput = page.locator('[data-composer-input="true"]').last()
    await secondInput.click()
    await secondInput.fill(secondDraft)
    await page.keyboard.press('Enter')
    await expect(page.locator(`${ARCHIVE_BANNER} button`)).toBeVisible({ timeout: 30000 })
    const bannerText = await page.locator(ARCHIVE_BANNER).innerText()
    const secondNav = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame(), timeout: 60000 })
    await page.locator(`${ARCHIVE_BANNER} button`).click()
    await secondNav
    await page.waitForLoadState('domcontentloaded', { timeout: 60000 })
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 60000 })
    await expect(page.locator(ARCHIVE_OVERLAY)).toHaveCount(0, { timeout: 60000 })
    await expect.poll(() => selected(page), { timeout: 30000 }).not.toBe(sid)
    await expect.poll(() => composerText(page), { timeout: 30000 }).toBe(secondDraft)
    await expect(page.locator(ARCHIVE_BUTTON)).toBeHidden({ timeout: 15000 })
    const secondStorage = await waitForPendingClear(page, expect)
    const secondChild = await selected(page)
    if (!secondStorage.current?.includes(secondChild)) throw new Error('toast continuation did not move the current session pointer')

    step('continue-failure-retry')
    await archiveRow.click()
    await expect(archiveRow).toHaveAttribute('aria-selected', 'true', { timeout: 15000 })
    await expect(page.locator(ARCHIVE_BUTTON)).toBeVisible({ timeout: 30000 })
    let failNext = true
    await page.route('**/api/session/fork', async route => {
      if (!failNext) return route.continue()
      failNext = false
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ type: 'server-response', rpcId: 'continue-failure',
          result: { ok: false, error: { code: 'gateway/internal', message: '模拟创建失败' } } }),
      })
    })
    const thirdDraft = `创建失败重试 ${Date.now()}`
    const thirdInput = page.locator('[data-composer-input="true"]').last()
    await thirdInput.click()
    await thirdInput.fill(thirdDraft)
    await page.locator(ARCHIVE_BUTTON).click()
    await expect(page.locator(`${ARCHIVE_BANNER} button`)).toBeVisible({ timeout: 30000 })
    const failureBanner = await page.locator(ARCHIVE_BANNER).innerText()
    if (!failureBanner.includes('模拟创建失败')) throw new Error('failure banner missing: ' + failureBanner)
    await expect.poll(() => selected(page), { timeout: 10000 }).toBe(sid)
    await expect.poll(() => composerText(page), { timeout: 10000 }).toBe(thirdDraft)
    await expect(page.locator(ARCHIVE_BUTTON)).toBeEnabled()
    const retryNav = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame(), timeout: 60000 })
    await page.locator(`${ARCHIVE_BANNER} button`).click()
    await retryNav
    await page.waitForLoadState('domcontentloaded', { timeout: 60000 })
    await page.locator('[data-sidebar-workspace-header]').waitFor({ timeout: 60000 })
    await expect(page.locator(ARCHIVE_OVERLAY)).toHaveCount(0, { timeout: 60000 })
    await expect.poll(() => selected(page), { timeout: 30000 }).not.toBe(sid)
    await expect.poll(() => composerText(page), { timeout: 30000 }).toBe(thirdDraft)
    await expect(page.locator(ARCHIVE_BUTTON)).toBeHidden({ timeout: 15000 })
    await page.unroute('**/api/session/fork')
    if (relevantConsoleErrors().length || pageErrors.length) {
      throw new Error('Browser errors during continuation: ' + JSON.stringify({ consoleErrors, pageErrors }))
    }
    return {
      firstChild, firstDraft, promptAccepted: true, firstStorage,
      toastBanner: bannerText, secondChild, secondDraft,
      failureBanner, thirdChild: await selected(page), thirdDraft,
      consoleErrors, pageErrors,
    }
  } finally {
    if (browser) await browser.close()
    await auth.dispose()
  }
}
