import { expect } from '@playwright/test'
import { inspectHistory, launchToken } from '../tests/browser.mjs'

const [port, log, sid] = process.argv.slice(2)
if (!/^\d{4,5}$/.test(port) || Number(port) === 3199) throw new Error('Expected isolated instance port')
const token = await launchToken(log)
const result = await inspectHistory({ origin: `http://127.0.0.1:${port}`, token, sid, edge: true, requireRecent: true }, expect)
console.log(JSON.stringify(result))
