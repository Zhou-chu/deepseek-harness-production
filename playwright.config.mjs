import { defineConfig } from '@playwright/test'

export default defineConfig({ testDir: 'tests', testMatch: '**/*.spec.mjs', reporter: 'list', use: { trace: 'off' } })
