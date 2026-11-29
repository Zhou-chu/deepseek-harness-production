# dsh-witness — DSH Web GUI 的只读旁路观察员

一个可插拔的 DeepSeek Harness（DSH）插件：在侧边栏新增 **Witness** 栏目（与 Files/SSH 同级、可开关），打开后是一个独立聊天面板。一位**永久只读**的智能体在每次回答前自动同步最新会话日志，结合项目文件，帮你随时把握主 agent 正在进行的工作——**不打断、不影响、不写入**。

```text
你（Witness 面板）：现在项目进展如何？
Witness：主会话刚完成差分摄取模块（[#1204·14:02] 提交 ingest.js），
         当前卡在 spill 展开工具的分页参数上（[#1219] RESULT(错误) offset 越界）…
```

## 功能

- **侧边栏集成**：Witness 条目自愈式注入，点击开/关面板；面板是会话中央窗格上的独立覆盖层，与主界面互不干扰。
- **只读智能体**：仅绑定六个只读工具（`list_dir` / `read_file` / `search_text` / `project_tree` / `session_history_page` / `spill_expand`）；路径守卫双重校验（根内判定 + 符号链接复核）；不存在任何写操作或命令执行能力。
- **最新事实回答**：每次提问先经宿主权威 RPC 增量同步会话日志（游标式差分 + 缺口回填），再装配项目树快照与活动窗口。
- **超大日志也不怕**：System Context 分层压缩 —— 逐字窗口 + 结构化滚动摘要 + 老内容落盘占位（`⟪已落盘 spill-…⟫`），模型需要细节时按索引回查磁盘。详见 [docs/CONTEXT-PIPELINE.md](docs/CONTEXT-PIPELINE.md)。
- **作用域受限的斜杠命令**：`/help` `/status` `/compact` `/clear` 只作用于 witness 自身的上下文与记忆，绝不触碰主 agent 的会话、文件或任务。

## 安装（本机 profile 挂载）

```powershell
# 在仓库目录执行；默认挂到 web profile（兼容 Windows PowerShell 5.1 与 pwsh 7）
cd D:\code\dsh_witness
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1     # -ProfileName work 可指定其他 profile
# 然后重启 DSH（GUI 会随宿主进程一起重启）
```

脚本做三件事：把本仓库以 `file:` 依赖写进 `~/.dsh/profiles/web/package.json` →
`pnpm install` → 向该 profile 的 `cordis.patch.yml` 追加 insert 行。卸载用
`powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1`。

## 使用

1. 重启后在左侧边栏点击 **Witness**（眼睛图标）。
2. 面板标题下方显示当前观察的会话——跟随主界面左侧选中的会话自动切换。
3. 直接提问即可，例如「目前项目结构是什么？」「刚才改了哪些文件？」「现在的阻塞是什么？」。
4. 回答中的 `[#1234·14:02]` 是会话日志事件序号，可追问「#1204 具体做了什么」让 witness 用翻页工具回查。
5. 斜杠命令：
   | 命令 | 作用 |
   | --- | --- |
   | `/status` | 各上下文层占用、同步游标、落盘数、模型路由 |
   | `/compact` | 立即把活动窗口压缩进滚动摘要并释放上下文 |
   | `/clear` | 清空 witness 对话与记忆（保留同步游标，不重复摄取） |
   | `/help` | 命令帮助 |

## 配置

设置命名空间 `dsh-witness`（Web 设置界面实时生效），或在 cordis 组合行里写 `config:`。全部字段见 [docs/ARCHITECTURE.md §5](docs/ARCHITECTURE.md)：总预算、窗口/摘要/对话三层配额、落盘阈值、模型路由覆盖等。

## 开发与测试

```powershell
pwsh scripts/link-dev-deps.ps1   # 把宿主包 junction 进本仓库（跑测试需要一次）
npm test                          # 9 个测试文件、60+ 用例，零外部服务
npm run check                     # node --check 双入口语法验证
```

文档地图：[总体架构](docs/ARCHITECTURE.md) · [lib 层逐文件说明](lib/DOCS.md) · [压缩管线](docs/CONTEXT-PIPELINE.md) · [通信协议](docs/PROTOCOL.md) · [测试层](test/DOCS.md)

## 许可

Apache-2.0
