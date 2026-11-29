import { test } from 'node:test'
import assert from 'node:assert/strict'
import { historyRequestSummary, requestMetrics } from './request-metrics.mjs'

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

test('first-render diagnostic retains only bounded request metrics', () => {
  const rows = [
    {path:'/api/session/page', requested:10, before:1234, httpStatus:200, responseMs:25, records:3,
      ok:true, hasMore:false, first:123, error:'private content', sessionId:'private id', token:'private token'},
    {path:'/api/custom/private', requested:20},
    {path:'/api/session/events', requested:30, before:null, failed:true, queuedMs:NaN},
  ]
  const result = historyRequestSummary(rows, 100)
  assert.deepEqual(result, [
    {kind:'page', older:true, elapsedMs:90, httpStatus:200, responseMs:25, records:3, ok:true, hasMore:false},
    {kind:'events', older:false, elapsedMs:70, failed:true},
  ])
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.equal(historyRequestSummary(Array(20).fill(rows[0]), 100).length, 8)
})

test('RPC families distinguish known pending services and collapse arbitrary paths', () => {
  const metrics = requestMetrics('http://localhost:1234')
  const req = path => ({ url: () => 'http://localhost:1234' + path, resourceType: () => 'fetch',
    timing: () => ({requestStart: 20, responseStart: 30, responseEnd: 40}) })
  const session = req('/api/session/page?token=private'), other = req('/api/unique-private-value/extra')
  const model = req('/api/model/catalog')
  metrics.start(session, 0); metrics.start(other, 10); metrics.start(model, 20)
  metrics.headers(session); metrics.finish(session, 40); metrics.finish(other, 50, true)
  const result = metrics.snapshotFamilies(100)
  assert.equal(result.session.finished, 1)
  assert.equal(result.session.maxQueueMs, 20)
  assert.equal(result['other-api'].failed, 1)
  assert.equal(result.model.awaitingHeaders, 1)
  assert.equal(result.model.maxPendingMs, 80)
  assert.deepEqual(Object.keys(result).sort(), ['model','other-api','session'])
  assert.ok(!JSON.stringify(result).includes('private'))
})
