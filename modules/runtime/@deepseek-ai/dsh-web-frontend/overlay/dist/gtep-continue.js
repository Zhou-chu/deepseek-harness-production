(() => {
  const ARCHIVE_IDS = new Set([
    'session-24cee685-05ac-44fb-9521-cb5f9eda6c28',
    'session-00000000-0000-4000-8000-000000000041',
  ])
  const ARCHIVE_TITLES = /快速交付会话|GTEP fixture/
  const BUTTON_ID = 'gtep-continue-button'
  const BANNER_ID = 'gtep-continue-banner'
  const OVERLAY_ID = 'gtep-continue-overlay'
  const PENDING_KEY = 'gtep-continue-pending-v1'
  const CURRENT_KEY = 'dsh.sessions.current'
  let busy = false
  let resuming = false
  let resumeStarted = false
  let lastAlert = null
  let bannerTimer = null

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

  const currentId = () => {
    try {
      const value = JSON.parse(localStorage.getItem(CURRENT_KEY) || 'null')
      return typeof value?.sessionId === 'string' ? value.sessionId : ''
    } catch {
      return ''
    }
  }
  const selectedId = () => {
    const row = document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
    return row ? row.getAttribute('data-row-key').slice('session:'.length) : currentId()
  }
  const pageTitle = () => document.title.replace(/\s*—\s*DeepSeek Harness\s*$/, '')
  const isArchive = () => ARCHIVE_IDS.has(selectedId())
    || (ARCHIVE_TITLES.test(pageTitle()) && !pageTitle().includes('（继续）'))
  const archiveId = () => ARCHIVE_IDS.has(selectedId()) ? selectedId()
    : pageTitle().includes('GTEP fixture') ? 'session-00000000-0000-4000-8000-000000000041'
      : 'session-24cee685-05ac-44fb-9521-cb5f9eda6c28'
  const composer = () => document.querySelector('[data-composer-input="true"]')
  const draftText = () => composer()?.innerText || ''
  const conversationKey = id => `dsh.conversation.${id}`

  function readPending() {
    try {
      const value = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null')
      return value && typeof value.child === 'string' ? value : null
    } catch {
      return null
    }
  }

  function writePending(value) {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(value))
  }

  function clearPending() {
    sessionStorage.removeItem(PENDING_KEY)
  }

  function readDraftState(id) {
    try {
      const value = JSON.parse(localStorage.getItem(conversationKey(id)) || 'null')
      return value && typeof value === 'object' ? value : null
    } catch {
      return null
    }
  }

  function moveDraft(archive, child, text) {
    try {
      const source = readDraftState(archive) ?? {}
      const draft = { ...(source.draft ?? {}), text }
      localStorage.setItem(conversationKey(child), JSON.stringify({ ...source, draft }))
      localStorage.setItem(CURRENT_KEY, JSON.stringify({ sessionId: child }))
      return true
    } catch {
      return false
    }
  }

  function clearArchiveDraft(archive) {
    try {
      localStorage.removeItem(conversationKey(archive))
    } catch {}
  }

  async function fork() {
    const rpcId = crypto.randomUUID()
    const response = await fetch(new URL('./api/session/fork', location.href), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'client-request', rpcId, method: 'session/fork',
        payload: { args: { request: { sessionId: archiveId(), allowMigration: false } } },
      }),
    })
    const envelope = await response.json()
    const result = envelope?.result
    if (!result?.ok) throw new Error(result?.error?.message || '创建新会话失败')
    const child = result.value?.sessionId
    if (!child) throw new Error('创建新会话失败：没有返回会话 ID')
    return child
  }

  function dismissPreview() {
    if (!document.getElementById('root')?.hasAttribute('inert')) return
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog || !/预览|Preview/.test(dialog.innerText || '')) return
    const buttons = dialog.querySelectorAll('button')
    buttons[buttons.length - 1]?.click()
  }

  async function openChild(child) {
    const deadline = Date.now() + 45000
    while (Date.now() < deadline) {
      if (selectedId() === child) return true
      dismissPreview()
      const row = document.querySelector(`[data-row-key="session:${child}"]`)
      if (row) {
        row.click()
        await sleep(350)
        if (selectedId() === child) return true
      }
      for (const group of document.querySelectorAll('[data-row-key^="workspace:"][aria-expanded="false"]')) group.click()
      await sleep(500)
    }
    return false
  }

  async function waitForComposer(timeout = 45000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if (composer()) return true
      await sleep(200)
    }
    return false
  }

  async function waitForDraft(text, timeout = 30000) {
    if (!text) return true
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if ((composer()?.innerText || '').includes(text)) return true
      await sleep(200)
    }
    return false
  }

  async function restoreDraft(text) {
    if (!text) return true
    const input = composer()
    if (!input) return false
    input.focus()
    if ((input.innerText || '').includes(text)) return true
    const range = document.createRange()
    range.selectNodeContents(input)
    range.collapse(false)
    const selection = getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    document.execCommand('insertText', false, text)
    await sleep(150)
    return (input.innerText || '').includes(text)
  }

  function showOverlay(message) {
    let overlay = document.getElementById(OVERLAY_ID)
    if (!overlay) {
      overlay = document.createElement('div')
      overlay.id = OVERLAY_ID
      overlay.style.cssText = 'position:fixed;inset:0;z-index:10002;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.82);color:#222;font-size:14px;font-weight:500'
      document.body.appendChild(overlay)
    }
    overlay.textContent = message
    overlay.style.display = 'flex'
  }

  function hideOverlay() {
    document.getElementById(OVERLAY_ID)?.remove()
  }

  function showBanner(message, action = null, label = '重试', autoHide = true) {
    let banner = document.getElementById(BANNER_ID)
    if (!banner) {
      banner = document.createElement('div')
      banner.id = BANNER_ID
      banner.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:10003;max-width:640px;padding:10px 14px;border:1px solid #d9534f;border-radius:8px;background:#fff;color:#a94442;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.15)'
      document.body.appendChild(banner)
    }
    banner.replaceChildren(document.createTextNode(message + ' '))
    if (action) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.style.cssText = 'margin-left:8px;padding:2px 8px;cursor:pointer'
      button.onclick = () => { banner.remove(); action() }
      banner.appendChild(button)
    }
    if (bannerTimer) clearTimeout(bannerTimer)
    bannerTimer = autoHide ? setTimeout(() => banner?.remove(), 20000) : null
  }

  function setButton(label, disabled) {
    const button = document.getElementById(BUTTON_ID)
    if (!button) return
    button.disabled = disabled
    button.textContent = label
  }

  async function resumePending() {
    if (resuming) return
    const pending = readPending()
    if (!pending) return
    resuming = true
    showOverlay('正在打开新会话…')
    try {
      if (!(await openChild(pending.child))) {
        throw new Error('新会话已创建，但侧栏尚未显示。请刷新页面后重试')
      }
      clearPending()
      hideOverlay()
      if (await waitForComposer(20000)) {
        if (!(await waitForDraft(pending.text || '')) && !(await restoreDraft(pending.text || ''))) {
          console.warn('[gtep-continue] draft remains in session storage')
        }
        composer()?.focus()
      }
      clearArchiveDraft(pending.archive)
    } catch (error) {
      hideOverlay()
      showBanner((error instanceof Error ? error.message : String(error)) + '（原会话和草稿已保留）', resumePending, '重试', false)
    } finally {
      resuming = false
    }
  }

  async function continueSession() {
    if (busy) return
    busy = true
    const text = draftText()
    const archive = archiveId()
    setButton('正在创建…', true)
    showOverlay('正在从归档创建新会话…')
    try {
      const child = await fork()
      writePending({ child, archive, text })
      moveDraft(archive, child, text)
      showOverlay('新会话已创建，正在打开…')
      await sleep(300)
      location.reload()
    } catch (error) {
      hideOverlay()
      showBanner((error instanceof Error ? error.message : String(error)) + '（原会话和草稿已保留）', continueSession, '重试', false)
      busy = false
      setButton('在新会话继续', false)
    }
  }

  function mount() {
    if (!document.body) return
    let button = document.getElementById(BUTTON_ID)
    if (!button) {
      button = document.createElement('button')
      button.id = BUTTON_ID
      button.type = 'button'
      button.textContent = '在新会话继续'
      button.title = '从当前归档会话创建一个可继续的新会话'
      button.style.cssText = 'position:fixed;top:10px;right:104px;z-index:10000;padding:4px 10px;border:1px solid #bbb;border-radius:8px;background:#fff;color:#222;font-size:12px;line-height:18px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)'
      button.onclick = continueSession
      document.body.appendChild(button)
    }
    button.style.display = isArchive() ? 'inline-block' : 'none'
    for (const alert of document.querySelectorAll('[role="alert"]')) {
      if (alert === lastAlert) continue
      if (!/read-only|ARCHIVE_READ_ONLY|Fork session/i.test(alert.innerText || '')) continue
      lastAlert = alert
      alert.style.pointerEvents = 'auto'
      showBanner('此归档会话为只读，请在新会话中继续。', continueSession, '在新会话继续', false)
      if (alert.querySelector('[data-gtep-continue]')) continue
      const action = document.createElement('button')
      action.type = 'button'
      action.dataset.gtepContinue = 'true'
      action.textContent = '在新会话继续'
      action.style.cssText = 'margin-left:8px;padding:2px 8px;cursor:pointer'
      action.onclick = continueSession
      alert.appendChild(action)
    }
    if (!resumeStarted && readPending()) {
      resumeStarted = true
      void resumePending()
    }
    document.documentElement.dataset.gtepResume = JSON.stringify({
      started: resumeStarted, resuming, pending: readPending() !== null,
    })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true })
  else mount()
  new MutationObserver(mount).observe(document, { childList: true, subtree: true })
  addEventListener('load', mount, { once: true })
  setInterval(mount, 800)
})()
