import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { inspectHistory, launchToken } from '../tests/browser.mjs'
import { hasPendingTurn } from './activity.mjs'

const [base, mode] = process.argv.slice(2)
let phase = 'configuration'
process.on('uncaughtExceptionMonitor', error => {
  const identifier = value => typeof value === 'string' && /^[a-z0-9_/-]{1,80}$/i.test(value) ? value : undefined
  console.error('production-probe-failure ' + JSON.stringify({ phase, name: identifier(error?.name),
    code: identifier(error?.code), cause: identifier(error?.cause?.code) }))
})
const origin = 'http://127.0.0.1:3199'
const readJson = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
const settings = await readJson(join(base, 'operations/github-cd/desktop.json'))
if (!/^source\/home\/\.native-history\/[a-zA-Z0-9_-]+$/.test(settings.gtepArchive)) throw new Error('Invalid production archive location')
const archive = await readJson(join(base, settings.gtepArchive, 'manifest.json'))
const sid = archive.id
const dispatchPath = join(base, 'service-dispatch.json')
const dispatch = JSON.parse((await readFile(dispatchPath, 'utf8')).replace(/^\uFEFF/, ''))
let current
try { process.kill(dispatch.pid, 0); current = true } catch {}
if (!current && mode === 'idle') { console.log('{}'); process.exit(0) }
if (!current) throw new Error('Harness process is unavailable')

let token
phase = 'readiness'
const deadline = Date.now() + (mode === 'idle' ? 5000 : 200000)
while (Date.now() < deadline) {
  token = await launchToken(dispatch.stdout).catch(() => undefined)
  if (token) break
  await new Promise(resolve => setTimeout(resolve, 500))
}
if (!token) throw new Error('Harness did not announce readiness')
phase = 'authentication'
const response = await fetch(origin + '/?token=' + encodeURIComponent(token), { signal: AbortSignal.timeout(20000), redirect: 'manual' })
const cookie = response.headers.getSetCookie().map(row => row.split(';')[0]).join('; ')
if (!cookie) throw new Error('Local launch authentication failed')
const get = async path => {
  const result = await fetch(origin + path, { headers: { cookie }, signal: AbortSignal.timeout(15000) })
  if (!result.ok) throw new Error('Local route failed')
  return result.json()
}
async function rpc(method, args) {
  const result = await fetch(`${origin}/api/${method}`, {
    method: 'POST', signal: AbortSignal.timeout(20000), headers: { cookie, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args } }),
  })
  const envelope = (await result.json()).result
  if (!envelope?.ok) throw new Error('Local Harness RPC failed')
  return envelope.value
}

let proof
if (mode === 'idle') {
  phase = 'activity'
  const active = (await get('/thoughtdag/api/sessions')).sessions
  for (const row of active) {
    const state = await rpc('session/state', { request: { sessionId: row.id } })
    if (hasPendingTurn(state)) throw new Error('Harness has an active turn')
  }
  proof = { idle: true }
} else {
  phase = 'replay-limit'
  const file = await readFile(join(base, 'runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js'), 'utf8')
  if (!file.includes('const SESSION_REPLAY_MAX_BYTES = 256 * 1024 * 1024;')) throw new Error('Replay guard changed')
  const address = { kind: 'session', sessionId: sid }
  phase = 'latest-page-api'
  const latest = await rpc('session/page', { request: { address, maxMessages: 120 } })
  const first = latest.records[0].event.seq
  phase = 'older-page-api'
  const older = await rpc('session/page', { request: { address, maxMessages: 120, throughSeq: latest.cursor, beforeSeq: first } })
  if (older.records.at(-1).event.seq !== first - 1) throw new Error('History range is discontinuous')
  proof = { replayLimitMiB: 256, archivePages: 2, browser: null }
  if (mode === 'browser' || mode === 'history') {
    proof.browser = await inspectHistory({ origin, token, sid, edge: true, requireRecent: mode === 'browser',
      step: name => { phase = name }, onDiagnostic: data => console.error('production-probe-diagnostic ' + JSON.stringify(data)) }, expect)
  }
  phase = 'plugin-inventory'
  const inventoryStart = performance.now()
  await rpc('pluginInventory/list', {})
  const pluginInventoryMs = Math.round(performance.now() - inventoryStart)
  if (pluginInventoryMs >= 5000) throw new Error('Plugin inventory blocked the Host')
  proof.pluginInventoryMs = pluginInventoryMs
}
phase = 'same-process'
const currentDispatch = JSON.parse((await readFile(dispatchPath, 'utf8')).replace(/^\uFEFF/, ''))
if (currentDispatch.pid !== dispatch.pid) throw new Error('Harness was replaced during the test')
console.log(JSON.stringify(proof))
