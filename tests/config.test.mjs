import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('deployment remains pull-only and publishes main builds after Playwright', () => {
  const yaml = read('../.github/workflows/pipeline.yml')
  assert.ok(yaml.indexOf('npm run e2e') < yaml.indexOf('Publish tested desktop artifact'))
  assert.match(yaml, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/)
  assert.doesNotMatch(yaml, /runs-on:\s*self-hosted|pull_request_target/)
})

test('Vercel publishes the standalone release site', () => {
  const cfg = JSON.parse(read('../dashboard/vercel.json'))
  assert.equal(cfg.outputDirectory, 'public')
  assert.match(read('../dashboard/public/index.html'), /<title>Harness 发布流程<\/title>/)
})
