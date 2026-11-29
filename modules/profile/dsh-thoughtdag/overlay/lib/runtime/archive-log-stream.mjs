import { createZstdDecompress } from 'node:zlib'
import { PassThrough, Readable } from 'node:stream'
import { open } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'

const ZSTD_MAGIC = 0xfd2fb528
const WINDOW_BYTES = 64 * 1024

/**
 * Read complete Zstd frames from a snapshot of a growing log. Node 24 may
 * ignore the second frame when one input chunk straddles a frame boundary.
 * Every yielded chunk therefore belongs to only one frame.
 */
async function* completeFrameChunks(file, size) {
  let window = Buffer.alloc(0)
  let windowAt = 0
  async function header(at, bytes) {
    if (at + bytes > size) return null
    if (at < windowAt || at + bytes > windowAt + window.length) {
      const buffer = Buffer.allocUnsafe(Math.min(WINDOW_BYTES, size - at))
      const { bytesRead } = await file.read(buffer, 0, buffer.length, at)
      window = buffer.subarray(0, bytesRead)
      windowAt = at
    }
    const offset = at - windowAt
    return offset + bytes <= window.length ? window.subarray(offset, offset + bytes) : null
  }

  let start = 0
  while (start < size) {
    const prefix = await header(start, 5)
    if (!prefix || prefix.readUInt32LE(0) !== ZSTD_MAGIC) return
    const descriptor = prefix[4]
    const contentSizeFlag = descriptor >>> 6
    const dictionaryFlag = descriptor & 3
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const sizeBytes = contentSizeFlag === 0 ? Number(Boolean(descriptor & 32)) : 1 << contentSizeFlag
    let end = start + 5 + ((descriptor & 32) ? 0 : 1) + dictionaryBytes + sizeBytes
    for (;;) {
      const block = await header(end, 3)
      if (!block) return
      const tag = block.readUIntLE(0, 3)
      const type = (tag >>> 1) & 3
      if (type === 3) return
      end += 3 + (type === 1 ? 1 : tag >>> 3)
      if (tag & 1) break
    }
    if (descriptor & 4) end += 4
    if (end > size) return

    for (let at = start; at < end;) {
      const available = at >= windowAt ? windowAt + window.length - at : 0
      if (available > 0) {
        const bytes = Math.min(available, end - at)
        yield window.subarray(at - windowAt, at - windowAt + bytes)
        at += bytes
        continue
      }
      const bytes = Math.min(WINDOW_BYTES, end - at)
      const chunk = await header(at, bytes)
      if (!chunk) return
      yield chunk
      at += bytes
    }
    start = end
  }
}

export async function streamArchivedLog(file, size, response) {
  // Respect socket backpressure and let pipeline cancel both streams when the
  // browser closes the request. The route owns the FileHandle.
  await pipeline(
    Readable.from(completeFrameChunks(file, size), { objectMode: false }),
    createZstdDecompress(),
    response
  )
}


/** Decode the same complete-frame snapshot as the download route, one JSONL
 * line at a time. The caller can stop early without leaving a reader open. */
export async function* archivedLogLines(path, { maxCompressedBytes = Infinity } = {}) {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    if (size > maxCompressedBytes) throw new RangeError('Compressed session log exceeds the index size limit')
    const input = new PassThrough()
    const lines = createInterface({ input, crlfDelay: Infinity })
    const transfer = streamArchivedLog(file, size, input)
    // The transfer may fail before the line iterator finishes.
    transfer.catch(() => {})
    try {
      yield* lines
      await transfer
    } finally {
      lines.close()
      input.destroy()
      await transfer.catch(() => {})
    }
  } finally {
    await file.close()
  }
}
