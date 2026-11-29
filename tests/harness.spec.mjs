import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { constants, zstdCompressSync } from 'node:zlib'
import { mkdtemp, mkdir, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fixtureId, inspectHistory } from './browser.mjs'

const bin = resolve('runtime/node_modules/@deepseek-ai/dsh/lib/bin.js')
const pack = raw => zstdCompressSync(raw, { params: { [constants.ZSTD_c_checksumFlag]: 1 } })
const lines = values => Buffer.from(values.map(v => JSON.stringify(v) + '\n').join(''))

test('production runtime renders and pages the native history on a clean fixture', async () => {
  test.setTimeout(230000)
  const home = await mkdtemp(join(tmpdir(), 'dsh-playwright-'))
  const profile = join(home, 'profiles', 'web')
  const cwd = 'C:\\GTEP-fixture'
  const sessionDir = join(home, 'sessions', '--C-GTEP-fixture--', fixtureId)
  const archive = join(home, 'archive')
  for (const dir of [profile, sessionDir, archive]) await mkdir(dir, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-playwright-fixture', private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } } }))
  await writeFile(join(profile, 'cordis.yml'), '[]\n')
  await writeFile(join(profile, 'cordis.patch.yml'), '- id: llm-deepseek\n  config:\n    baseURL: http://127.0.0.1:1\n    apiKeyEnv: DSH_TEST_LOCAL_KEY\n- id: llm-deepseek-account\n  disabled: true\n- id: llm-deepseek-api-key\n  disabled: true\n')
  let seq = 0
  const time = 1760000000000
  const event = (type, data, surfaceOp) => ({ type, data, seq: seq++, time: time + seq, ...(surfaceOp ? { surfaceOp } : {}) })
  const blocks = []
  const encoded = [pack(lines([{ type: 'session', version: 4, id: fixtureId, cwd, createdAt: time, isSeeded: false, delegationDepth: 0 }]))]
  for (let block = 0; block < 7; block++) {
    const first = seq
    const events = block === 0 ? [event('session/end-seed', {})] : []
    for (let i = 1; i <= 24; i++) {
      const turn = block * 24 + i, step = 1
      const source = { kind: 'user', rpcId: `fixture-${turn}` }
      const message = { role: 'assistant', id: `assistant-${turn}`, source: { kind: 'model', provider: 'fixture', model: 'fixture' }, content: [{ type: 'text',
        text: '**Archive fixture**\n\n| Step | Result |\n| --- | --- |\n| Read | OK |\n\n```js\nconst ready = true;\n```' }] }
      events.push(event('turn/start', { turn }), event('step/start', { turn, step }),
        event('user/message', { id: `user-${turn}`, role: 'user', content: [{ type: 'text', text: `Fixture turn ${turn}` }], source }, 'append'),
        event('tool/call', { turn, step, callId: `tool-${turn}`, name: 'read', arguments: '{"path":"fixture.txt"}' }),
        event('assistant/message', { turn, step, message, usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, stream: [] }, 'append'),
        event('step/end', { turn, step }), event('turn/end', { turn, reason: { kind: 'completed' } }))
    }
    const plain = lines(events)
    const compressed = pack(plain)
    blocks.push({ first, end: seq, bytes: plain.length })
    encoded.push(compressed)
    await writeFile(join(archive, `${block}.zst`), compressed)
  }
  const logPath = join(sessionDir, 'session.v4.jsonl.zstd')
  await writeFile(logPath, Buffer.concat(encoded))
  const witness = await stat(logPath, { bigint: true })
  const index = join(archive, 'manifest.json')
  await writeFile(index, JSON.stringify({ id: fixtureId, end: seq, blocks, title: 'GTEP fixture',
    compressedSourceBytes: Number(witness.size), modifiedSourceMs: Number(witness.mtimeNs / 1000000n) }))
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(DSH_|HCP_|MNEMON_|THOUGHTDAG_)|TOKEN|SECRET|API_KEY/i.test(name)))
  const child = spawn(process.execPath, [bin, 'web', '--port', '0', '--no-open'], { cwd: home, windowsHide: true,
    env: { ...env, DSH_HOME: home, DSH_NATIVE_HISTORY_INDEX: index, DSH_NATIVE_HISTORY_ID: fixtureId,
      DSH_TEST_LOCAL_KEY: 'fixture', DSH_SOAK_PASSIVE_HISTORY: '1', DSH_SOAK_BYTE_CACHE: '1' } })
  let match, output = ''
  child.stdout.on('data', data => {
    output = (output + data.toString()).slice(-16000)
    match ||= /http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/.exec(output)
  })
  child.stderr.resume()
  try {
    await expect.poll(() => Boolean(match) || child.exitCode !== null, { timeout: 120000 }).toBe(true)
    expect(Boolean(match), 'Isolated Harness announced readiness').toBe(true)
    const result = await inspectHistory({ origin: `http://127.0.0.1:${match[1]}`, token: match[2], sid: fixtureId, requireRecent: false }, expect)
    expect(result.historyPages.length).toBe(4)
  } finally {
    child.kill()
  }
})
