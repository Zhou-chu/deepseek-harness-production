# @local/dsh-opencode-zen-fix

dsh-opencode-zen（v0.1.0）的兼容 shim：其 `OpenCodeZenAdapter` 缺少新版 dsh-llm 必需的
`prepareCall`，选中 opencode 系模型即报 `adapter.prepareCall is not a function`。

本包监听 `llm/adapters-updated`，为缺失该方法的 adapter 注入
`prepareCall = resolveModel + stream 包装`，使 zen 路由恢复正常。

## 来源与维护

- 2026-08-30 从 `~/.dsh/profiles/web/node_modules/@local/dsh-opencode-zen-fix`（手工放置、
  未登记依赖，重装易丢）升格为独立包，登记进 profile `package.json`：
  `"@local/dsh-opencode-zen-fix": "file:D:/code/dsh-opencode-zen-fix"`。
- 生效方式：profile `cordis.patch.yml` 的 insert 条目 `opencode-zen-fix`（重启生效）。
- 上游修复后（dsh-opencode-zen 提供 prepareCall）可整体退役：从 package.json 移除依赖、
  从 cordis.patch.yml 移除 insert 条目即可。
