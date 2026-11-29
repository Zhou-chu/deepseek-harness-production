import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const sender = fileURLToPath(new URL('../ops/sentry.mjs', import.meta.url))
test('missing Sentry configuration is explicitly observable without sending', () => {
  const result = spawnSync(process.execPath, [sender, 'unavailable', 'deployment', 'failed'], {
    env: { ...process.env, DSH_SENTRY_DSN: '' }, encoding: 'utf8'
  })
  assert.equal(result.status, 0)
  assert.equal(result.stdout.trim(), 'Sentry not configured')
  assert.equal(result.stderr, '')
})

test('unknown result is rejected before Sentry configuration is consulted', () => {
  const result = spawnSync(process.execPath, [sender, 'unavailable', 'deployment', 'arbitrary-result'], {
    env: { ...process.env, DSH_SENTRY_DSN: '' }, encoding: 'utf8'
  })
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
})
