import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { zstdDecompress } from 'node:zlib';
import { isAppendSurfaceEvent } from 'file:///E:/DeepSeekHarness-3199/runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-session/lib/index.js';
import { RemoteError } from 'file:///E:/DeepSeekHarness-3199/runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-typert-protocol/lib/index.js';

import { indexPath, targetId } from './archive-target.mjs';
const decompress = promisify(zstdDecompress);
const BLOCK_BYTES = 1200 * 1024;
let index;

export function isNativeArchive(id) {
  return id === targetId;
}

async function loadIndex() {
  if ((await stat(indexPath)).size > 1024 * 1024) throw new Error('The archive index is too large');
  const stored = await readFile(indexPath, 'utf8');
  const manifest = JSON.parse(stored);
  if (manifest.id !== targetId || !Array.isArray(manifest.blocks) || manifest.blocks.length > 4096) {
    throw new Error('Invalid local history index');
  }
  let expected = 0;
  for (const block of manifest.blocks) {
    if (block.first !== expected || !Number.isSafeInteger(block.end) || block.end <= expected
      || !Number.isSafeInteger(block.bytes) || block.bytes <= 0 || block.bytes > BLOCK_BYTES) {
      throw new Error('Invalid local history block');
    }
    expected = block.end;
  }
  if (expected !== manifest.end || expected === 0) throw new Error('Invalid local history range');
  return manifest;
}

function blockFor(blocks, seq) {
  let left = 0;
  let right = blocks.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (blocks[mid].end <= seq) left = mid + 1;
    else right = mid;
  }
  return left;
}

function windowStart(events, end, request) {
  let messages = 0;
  let turns = 0;
  for (let i = end - 1; i >= 0; i--) {
    const event = events[i];
    if (request.turnWindow !== undefined && event.type === 'turn/start') {
      turns++;
      if (messages >= request.turnWindow.minMessages && turns >= request.turnWindow.minTurns) return i;
    }
    if ((event.type !== 'user/message' && event.type !== 'assistant/message') || !isAppendSurfaceEvent(event)) continue;
    messages++;
    if (messages >= request.maxMessages) {
      const sources = event.sourceEventSeqs ?? [];
      let first = event.seq;
      for (const source of sources) if (source < first) first = source;
      return Math.max(0, first - events[0].seq);
    }
  }
  return 0;
}

export async function readNativeArchive(ctx, request, signal) {
  if (request.address.kind !== 'session' || !isNativeArchive(request.address.sessionId)) return undefined;
  const id = request.address.sessionId;
  if (ctx.sessions.get(id) !== undefined) return undefined;
  signal.throwIfAborted();
  const manifest = await (index ??= loadIndex().catch(error => { index = undefined; throw error; }));
  const metadata = await ctx.get('sessionPersistence')?.stat(id, { signal });
  if (metadata?.formatStatus !== 'current' || metadata.location?.kind !== 'jsonl'
    || metadata.header.id !== id || metadata.header.parentSession != null || metadata.header.origin === 'subagent') {
    throw new RemoteError('session/not-found', 'The local archive is unavailable', { sessionId: id });
  }
  const witness = await stat(metadata.location.path, { bigint: true });
  if (Number(witness.size) !== manifest.compressedSourceBytes || Number(witness.mtimeNs / 1000000n) !== manifest.modifiedSourceMs) {
    throw new RemoteError('gateway/internal', 'The local archive changed after indexing', {});
  }
  signal.throwIfAborted();
  const cursor = request.throughSeq ?? manifest.end - 1;
  if (cursor >= manifest.end) throw new RemoteError('gateway/bad-request', 'History cursor exceeds the archive', {});
  const end = Math.min(cursor + 1, request.beforeSeq ?? cursor + 1);
  const cached = ctx.get('sessionProjectionCache')?.cachedSnapshot(metadata.header, ['title', 'turnOutline', 'sessionListMetadata']);
  const projections = cached !== undefined && cached.asOfSeq <= cursor
    ? cached : { asOfSeq: cursor, values: cursor === manifest.end - 1 && typeof manifest.title === 'string' ? { title: manifest.title } : {} };
  if (end === 0) return { header: metadata.header, projections, page: { cursor, records: [], hasMore: false } };

  const number = blockFor(manifest.blocks, end - 1);
  const block = manifest.blocks[number];
  const path = join(dirname(indexPath), `${number}.zst`);
  if ((await stat(path)).size > BLOCK_BYTES + 64 * 1024) throw new Error('Compressed history block exceeds its limit');
  const raw = await decompress(await readFile(path, { signal }), { maxOutputLength: BLOCK_BYTES });
  signal.throwIfAborted();
  if (raw.length !== block.bytes || raw.at(-1) !== 10) throw new Error('History block size changed');
  const lines = raw.toString('utf8').slice(0, -1).split('\n');
  const events = lines.map(line => JSON.parse(line));
  if (events.length !== block.end - block.first || events.some((event, i) => event.seq !== block.first + i)) {
    throw new Error('The local history block is discontinuous');
  }
  const endAt = end - block.first;
  const startAt = windowStart(events, endAt, request);
  const records = events.slice(startAt, endAt).map(event => ({ type: 'event', event }));
  return { header: metadata.header, projections,
    page: { cursor, records, hasMore: block.first + startAt > 0 } };
}
