/** Bounded TTL cache for repeated plugin display-metadata lookups. */
const DEFAULT_TTL_MS = 300_000
const DEFAULT_MAX_ENTRIES = 512
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024

function sizeOf(value) {
  if (value === undefined) return 16
  try {
    return 64 + 2 * JSON.stringify(value).length
  } catch {
    return DEFAULT_MAX_BYTES
  }
}

/**
 * Reuse one package-metadata result for every Loader entry and agent-preset row
 * that names the same package under the same resolution base.
 * @param options - cache lifetime and memory bounds.
 * @returns a reader that calls `packages.metaOf` only on a miss.
 */
export function createPluginMetaCache({ ttlMs = DEFAULT_TTL_MS, maxEntries = DEFAULT_MAX_ENTRIES,
  maxBytes = DEFAULT_MAX_BYTES, now = Date.now } = {}) {
  const entries = new Map()
  let bytes = 0
  const remove = key => {
    const hit = entries.get(key)
    if (hit === undefined) return
    entries.delete(key)
    bytes -= hit.bytes
  }
  return function readPluginMetaCached(packages, specifier, base) {
    if (packages === undefined || base === undefined) return undefined
    const key = base + '\u0000' + specifier
    const at = now()
    const hit = entries.get(key)
    if (hit !== undefined) {
      if (at - hit.at < ttlMs) {
        entries.delete(key)
        entries.set(key, hit)
        return hit.value
      }
      remove(key)
    }
    const value = packages.metaOf(specifier, base)
    const size = sizeOf(value)
    if (size <= maxBytes) {
      for (;;) {
        if (entries.size === 0) break
        if (entries.size < maxEntries && bytes + size <= maxBytes) break
        remove(entries.keys().next().value)
      }
      entries.set(key, { at, value, bytes: size })
      bytes += size
    }
    return value
  }
}
