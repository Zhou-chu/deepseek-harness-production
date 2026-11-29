# @local/dsh-audit-hotfixes

2026-09 DSH 会话日志审查（`D:\code\dsh_boom\BUG-REPORT.md`）衍生的运行时热修插件。
让修复不依赖 vendor 文件直改：插件/核心更新冲刷原始补丁后，本插件持续生效。

## 修复项

| 钩子 | 对应 Bug | 行为 |
|---|---|---|
| `tools/pre-execute`（prepend 最外层） | BUG-1（omo-adapter tool-pair-validator） | 幂等白名单工具的「相同重复调用」拒绝改判 allow；守卫层/审批流不受影响 |
| `llm.prepareCall` 包装（inject llm） | BUG-3（dsh-llm effort 校验） | `UNSUPPORTED_REASONING_EFFORT` 且确带 effort 时剥离重试一次 |
| `tools/post-execute` | BUG-7（describe-image） | vendor 未配置时的误导报错改写为可操作指引 |

## 安装/注册

- 安装：复制本目录到 `~/.dsh/profiles/web/node_modules/@local/dsh-audit-hotfixes/`
- 注册：profile `cordis.patch.yml` insert 列表加 `- id: audit-hotfixes` + `name: '@local/dsh-audit-hotfixes'`
- 生效：重启 DSH web

与已打的本体/vendor 文件补丁并存安全：判定幂等（vendor 已放行时本插件为纯透传）。
不可插件化的本体补丁（BUG-2/5/6）保留在 dsh 本体文件中，重放步骤见 `D:\code\dsh_boom\PATCHES.md`。
