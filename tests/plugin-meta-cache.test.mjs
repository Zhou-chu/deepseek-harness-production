import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPluginMetaCache } from '../modules/runtime/@deepseek-ai/dsh-host-plugin-inventory/overlay/lib/plugin-meta-cache.mjs'

test('reuses metadata for the same package and resolution base', () => {
  const cache = createPluginMetaCache()
  let reads = 0
  const packages = { metaOf(specifier, base) { reads++; return { title: specifier, base } } }
  const first = cache(packages, '@scope/plugin', 'file:///profile/')
  const second = cache(packages, '@scope/plugin', 'file:///profile/')
  assert.equal(reads, 1)
  assert.equal(first.title, '@scope/plugin')
  assert.equal(second, first)
  cache(packages, '@scope/plugin', 'file:///other/')
  assert.equal(reads, 2)
})

test('caches absent metadata and bypasses disabled lookups', () => {
  const cache = createPluginMetaCache()
  let reads = 0
  const packages = { metaOf() { reads++; return undefined } }
  assert.equal(cache(packages, '@scope/missing', 'file:///profile/'), undefined)
  assert.equal(cache(packages, '@scope/missing', 'file:///profile/'), undefined)
  assert.equal(reads, 1)
  assert.equal(cache(undefined, '@scope/missing', 'file:///profile/'), undefined)
  assert.equal(cache(packages, '@scope/missing', undefined), undefined)
  assert.equal(reads, 1)
})

test('expires entries after the configured lifetime', () => {
  let current = 0
  const cache = createPluginMetaCache({ ttlMs: 100, now: () => current })
  let reads = 0
  const packages = { metaOf() { reads++; return { version: reads } } }
  assert.equal(cache(packages, '@scope/plugin', 'file:///profile/').version, 1)
  current = 99
  assert.equal(cache(packages, '@scope/plugin', 'file:///profile/').version, 1)
  current = 101
  assert.equal(cache(packages, '@scope/plugin', 'file:///profile/').version, 2)
})

test('evicts the least recently used entry and respects the memory bound', () => {
  const cache = createPluginMetaCache({ maxEntries: 2, maxBytes: 1024 })
  let reads = 0
  const packages = { metaOf(specifier) { reads++; return { specifier } } }
  cache(packages, 'a', 'base')
  cache(packages, 'b', 'base')
  cache(packages, 'a', 'base')
  cache(packages, 'c', 'base')
  assert.equal(reads, 3)
  cache(packages, 'b', 'base')
  assert.equal(reads, 4)
  cache(packages, 'a', 'base')
  assert.equal(reads, 5)
  const tiny = createPluginMetaCache({ maxBytes: 16 })
  tiny(packages, 'large', 'base')
  tiny(packages, 'large', 'base')
  assert.equal(reads, 7)
})
