import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const [release, phase, result] = process.argv.slice(2)
if (!/^(?:[a-f0-9]{40}|unavailable)$/.test(release) || !['browser', 'deployment'].includes(phase)) process.exit(1)
const allowedResults = ['failed', 'rolled-back', 'rejected-in-isolation', 'deferred', 'deployed', 'already-installed', 'awaiting-current-main-checks']
if (!allowedResults.includes(result)) process.exit(1)
const dsn = process.env.DSH_SENTRY_DSN ?? (await readFile('E:/DeepSeekHarness-3199/secrets/sentry-dsn', 'utf8').catch(() => '')).trim()
if (!dsn) {
  console.log('Sentry not configured')
  process.exit(0)
}
const project = new URL(dsn)
if (project.protocol !== 'https:') process.exit(1)
const parts = project.pathname.split('/').filter(Boolean)
const id = parts.pop()
if (!/^\d+$/.test(id ?? '')) process.exit(1)
const endpoint = new URL(`${parts.length ? '/' + parts.join('/') : ''}/api/${id}/envelope/`, project.origin)
const eventId = randomUUID().replaceAll('-', '')
const envelope = [
  { event_id: eventId, dsn, sent_at: new Date().toISOString() },
  { type: 'event' },
  { event_id: eventId, platform: 'other', level: ['failed', 'rolled-back', 'rejected-in-isolation'].includes(result) ? 'error' : 'info',
    timestamp: Date.now() / 1000, environment: 'desktop-production', release,
    message: `Harness release ${phase}: ${result}`, tags: { phase, result } },
].map(value => JSON.stringify(value)).join('\n') + '\n'
const response = await fetch(endpoint, { method: 'POST', body: envelope, signal: AbortSignal.timeout(8000),
  headers: { 'Content-Type': 'application/x-sentry-envelope' } })
if (!response.ok) process.exit(1)
console.log('Sentry event accepted')
