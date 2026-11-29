import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestMetrics } from './request-metrics.mjs'

test('aggregates finite timing without retaining raw URL or user data', () => {
  const metrics = requestMetrics('http://localhost:1234')
  const req = { url: () => 'http://localhost:1234/api/session/page?token=private', resourceType: () => 'fetch', timing: () => ({ requestStart: 200, responseStart: 230, responseEnd: 240 }) }
  metrics.start(req, 0)
  metrics.headers(req, 230)
  metrics.finish(req, 240)
  const result = metrics.snapshot(250)
  assert.deepEqual(result.history, { started: 1, finished: 1, failed: 0, pending: 0, awaitingHeaders: 0, maxPendingMs: 0, maxQueueMs: 200, maxResponseMs: 30, maxDownloadMs: 10 })
  assert.ok(!JSON.stringify(result).includes('private'))
})
test('distinguishes pending stream from pending request awaiting headers', () => {
  const metrics = requestMetrics('http://localhost:1234')
  const request = type => ({ url: () => 'http://localhost:1234/api/custom/private', resourceType: () => type })
  const a = request('eventsource'), b = request('fetch')
  metrics.start(a, 10); metrics.start(b, 20); metrics.headers(a, 30)
  assert.equal(metrics.snapshot(100).stream.awaitingHeaders, 0)
  assert.equal(metrics.snapshot(100).rpc.awaitingHeaders, 1)
  metrics.finish(b, 110, true)
  assert.equal(metrics.snapshot(120).rpc.failed, 1)
})
