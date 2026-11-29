import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ArtifactHeaderCache } from '../modules/runtime/@deepseek-ai/dsh-session-persistence-jsonl/overlay/lib/artifact-header-cache.mjs'

test('unchanged artifact headers share reads and return independent copies', async () => {
  const cache = new ArtifactHeaderCache()
  let reads = 0
  const revision = async () => 'rev-1'
  const load = async () => { reads++; return { header: { id: 'synthetic' }, formatStatus: 'current' } }
  const [one, two] = await Promise.all([cache.read('synthetic', revision, load), cache.read('synthetic', revision, load)])
  assert.equal(reads, 1)
  one.header.id = 'changed'
  assert.equal(two.header.id, 'synthetic')
  assert.equal((await cache.read('synthetic', revision, load)).header.id, 'synthetic')
  assert.equal(reads, 1)
})

test('revision changes, absence and failed reads never reuse stale headers', async () => {
  const cache = new ArtifactHeaderCache()
  let current = 'rev-1', reads = 0
  const revision = async () => current
  const load = async () => { reads++; return { header: { id: current } } }
  await cache.read('x', revision, load)
  current = 'rev-2'
  assert.equal((await cache.read('x', revision, load)).header.id, 'rev-2')
  current = undefined
  assert.equal(await cache.read('x', revision, load), undefined)
  current = 'rev-3'
  await assert.rejects(cache.read('x', revision, async () => { throw Error('read failed') }), /read failed/)
  assert.equal((await cache.read('x', revision, load)).header.id, 'rev-3')
  assert.equal(reads, 3)
})

test('cancelling one waiter does not cancel another and results remain bounded', async () => {
  const cache = new ArtifactHeaderCache(256)
  const abort = new AbortController()
  let release
  const revision = async () => 'same'
  const load = () => new Promise(resolve => { release = resolve })
  const first = cache.read('x', revision, load, abort.signal)
  const next = cache.read('x', revision, load)
  await new Promise(setImmediate)
  abort.abort(); await assert.rejects(first, { name: 'AbortError' })
  release({ header: { id: 'synthetic' } })
  assert.equal((await next).header.id, 'synthetic')
})

test('an artifact changed during a read is not cached at the old revision', async () => {
  const cache = new ArtifactHeaderCache()
  let current = '1', reads = 0
  const revision = async () => current
  await cache.read('x', revision, async () => { reads++; current = '2'; return { id: '1' } })
  assert.equal((await cache.read('x', revision, async () => { reads++; return { id: '2' } })).id, '2')
  assert.equal(reads, 2)
})

test('oversized entries are not retained past the memory budget', async () => {
  const cache = new ArtifactHeaderCache(128)
  let reads = 0
  const load = async () => { reads++; return { big: 'x'.repeat(200) } }
  await cache.read('x', async () => '1', load)
  await cache.read('x', async () => '1', load)
  assert.equal(reads, 2)
})
