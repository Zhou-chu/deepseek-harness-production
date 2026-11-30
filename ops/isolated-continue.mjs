import { expect } from '@playwright/test'
import { launchToken } from '../tests/browser.mjs'
import { inspectContinue } from '../tests/continue.mjs'

const [port, log, sid] = process.argv.slice(2)
if (!/^\d{4,5}$/.test(port) || Number(port) === 3199) throw new Error('Expected isolated instance port')
const token = await launchToken(log)
const result = await inspectContinue({ origin: `http://127.0.0.1:${port}`, token, sid }, expect)
console.log(JSON.stringify(result))
