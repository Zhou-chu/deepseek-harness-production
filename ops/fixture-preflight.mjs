import { expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { inspectHistory } from '../tests/browser.mjs'

const [runtime, home, index] = process.argv.slice(2)
const profile = join(home, 'profiles', 'web')
await mkdir(profile, { recursive: true })
await writeFile(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-real-data-qualification', private: true,
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } } }))
await writeFile(join(profile, 'cordis.yml'), '[]\n')
await writeFile(join(profile, 'cordis.patch.yml'), '- id: llm-deepseek\n  config:\n    baseURL: http://127.0.0.1:1\n    apiKeyEnv: DSH_TEST_LOCAL_KEY\n- id: llm-deepseek-account\n  disabled: true\n- id: llm-deepseek-api-key\n  disabled: true\n')
const { id } = JSON.parse(await readFile(index, 'utf8'))
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(DSH_|HCP_|MNEMON_|THOUGHTDAG_)|TOKEN|SECRET|API_KEY/i.test(name)))
const bin = join(runtime, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const child = spawn(process.execPath, [bin, 'web', '--port', '0', '--no-open'], { cwd: home, windowsHide: true,
  env: { ...env, DSH_HOME: home, DSH_NATIVE_HISTORY_INDEX: index, DSH_NATIVE_HISTORY_ID: id,
    DSH_TEST_LOCAL_KEY: 'isolated', DSH_SOAK_PASSIVE_HISTORY: '1', DSH_SOAK_BYTE_CACHE: '1', NODE_OPTIONS: '--max-old-space-size=2048' } })
let token, output = ''
child.stdout.on('data', data => {
  output = (output + data.toString()).slice(-16000)
  token ||= /http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/.exec(output)
})
child.stderr.resume()
try {
  await expect.poll(() => Boolean(token) || child.exitCode !== null, { timeout: 130000 }).toBe(true)
  if (!token) throw new Error('Isolated runtime failed to start')
  const result = await inspectHistory({ origin: `http://127.0.0.1:${token[1]}`, token: token[2], sid: id,
    production: true, requireRecent: true }, expect)
  console.log(JSON.stringify(result))
} finally {
  child.kill()
  if (child.exitCode === null) await new Promise(resolve => child.once('exit', resolve))
}
