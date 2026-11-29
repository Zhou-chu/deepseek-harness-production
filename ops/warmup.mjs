import { chromium, request } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { launchToken } from '../tests/browser.mjs'

const [base] = process.argv.slice(2)
if (!base) throw new Error('Expected the Harness base directory')
const dispatch = JSON.parse((await readFile(base + '/service-dispatch.json', 'utf8')).replace(/^\uFEFF/, ''))
const token = await launchToken(dispatch.stdout)
const origin = 'http://127.0.0.1:3199'
const auth = await request.newContext({ baseURL: origin })
try {
  const login = await auth.get('/?token=' + encodeURIComponent(token), { timeout: 25000 })
  if (!login.ok()) throw new Error('Warm-up authentication failed')
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const context = await browser.newContext({ storageState: await auth.storageState() })
    const page = await context.newPage()
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(60000)
    console.log(JSON.stringify({ warmed: true }))
  } finally {
    await browser.close()
  }
} finally {
  await auth.dispose()
}
