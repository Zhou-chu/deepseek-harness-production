import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { inspectHistory, launchToken } from '../tests/browser.mjs'

const [base] = process.argv.slice(2)
if (!base) throw new Error('Expected the Harness base directory')
const read = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
const dispatch = await read(join(base, 'service-dispatch.json'))
const settings = await read(join(base, 'operations/github-cd/desktop.json'))
const archive = await read(join(base, settings.gtepArchive, 'manifest.json'))
const token = await launchToken(dispatch.stdout)
const origin = 'http://127.0.0.1:3199'
const result = await inspectHistory({
  origin,
  token,
  sid: archive.id,
  requireRecent: false,
  edge: true,
  step: name => console.error('warmup ' + name),
}, expect)
console.log(JSON.stringify({ warmed: true, pages: result.historyPages?.length ?? 0 }))
