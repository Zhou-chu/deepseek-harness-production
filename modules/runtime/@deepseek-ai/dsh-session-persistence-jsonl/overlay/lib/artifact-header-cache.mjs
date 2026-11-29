/** Memory-bounded, revision-checked cache for validated artifact header metadata. */
export class ArtifactHeaderCache {
  #entries = new Map()
  #pending = new Map()
  #bytes = 0
  constructor(maxBytes = 8 * 1024 * 1024) { this.maxBytes = maxBytes }

  #remove(path) {
    const existing = this.#entries.get(path)
    if (existing) this.#bytes -= existing.bytes
    this.#entries.delete(path)
  }

  #remember(path, version, value) {
    const copy = structuredClone(value)
    const bytes = 128 + 2 * (path.length + version.length + JSON.stringify(copy).length)
    this.#remove(path)
    if (bytes > this.maxBytes) return
    while (this.#bytes + bytes > this.maxBytes) this.#remove(this.#entries.keys().next().value)
    this.#entries.set(path, { version, value: copy, bytes })
    this.#bytes += bytes
  }

  async read(path, revision, load, signal) {
    signal?.throwIfAborted()
    const version = await revision()
    signal?.throwIfAborted()
    if (version === undefined) { this.#remove(path); return undefined }
    const existing = this.#entries.get(path)
    if (existing?.version === version) {
      this.#entries.delete(path)
      this.#entries.set(path, existing)
      return structuredClone(existing.value)
    }
    const key = JSON.stringify([path, version])
    let pending = this.#pending.get(key)
    if (!pending) {
      pending = (async () => {
        const value = await load()
        if (value !== undefined && await revision() === version) this.#remember(path, version, value)
        return value
      })().finally(() => this.#pending.delete(key))
      this.#pending.set(key, pending)
    }
    const value = await waitFor(pending, signal)
    signal?.throwIfAborted()
    return structuredClone(value)
  }
}

function waitFor(pending, signal) {
  if (!signal) return pending
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    const done = () => signal.removeEventListener('abort', abort)
    pending.then(value => { done(); resolve(value) }, error => { done(); reject(error) })
  })
}
