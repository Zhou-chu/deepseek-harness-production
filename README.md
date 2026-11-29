# DeepSeek Harness 生产基线

运行版本为 `0.2.2-rc.5`。`runtime/` 保存 npm 锁文件。`modules/runtime/` 和 `modules/profile/` 按 npm 包记录版本与文件校验值，需要版本控制的本地改动保存在对应模块的 `overlay/`。`profile/` 保存插件锁文件和 pnpm 补丁。插件配置、凭据、会话、归档索引正文、缓存和日志保存在台式机。`modules/desktop/gtep-native-history/` 保存生产已有的历史分页桥接代码。

## 发布

GitHub Actions 在 Windows 生成锁定版本的运行时，校验各模块，运行单元测试和 Playwright，再为 `main` 的成功推送发布 `desktop-release`。测试使用合成会话和真实 Harness WebUI。生产验收使用台式机上已有的 GTEP 历史，结果保存在本机。

台式机的 `DSH GitHub CD` 计划任务每五分钟检查一次最新的 `main`。部署脚本通过 GitHub CLI 核对提交和工作流结果，只读取该构建的发布包。文件更新前，`ops/profile-rehearsal.py` 在独立目录装配生产插件及兼容性配置，以生产会话副本验收。模型与外部入口置于测试配置。Playwright 要求最近会话请求在 12 秒内返回，并从侧栏打开 GTEP 后向前加载三页。插件清单冷请求必须低于 5 秒，且验收期间轮询接口不得因事件循环阻塞而超时。未索引的超限会话必须触发 256 MiB 回放上限。

部署前再次检查活动会话并备份旧文件。生产 WebUI 复测最近会话、Markdown、表格、代码块、工具调用和历史分页。验收失败时恢复文件、启动旧版并验证历史读取。相同文件的基线发布只检查生产分页接口和回放上限。

生产回执、隔离跟踪和备份位于 `E:/DeepSeekHarness-3199/operations/github-cd/`。修改模块时更新对应 `module.json` 中的 `overlays` 校验值。更换 npm 包版本、迁移配置或移除已管理的文件需要显式调整版本和迁移规则。

GitHub Actions 无法分配 runner 时，仓库所有者可以在台式机运行 `ops/local-release.ps1`。它校验本地提交和 GitHub 的 `main` 一致，执行相同的测试，发布私有 Release 并写入提交状态。部署任务同时核对状态发布者、标签提交和发布包内容。该备用方式需要在本机启动验证。

## 观测与发布页

Sentry 接收部署结果和回滚事件。将项目 DSN 保存在台式机的 `secrets/sentry-dsn` 或 `DSH_SENTRY_DSN`。上报字段只包含构建提交、阶段和结果。

Vercel 项目的根目录为 `dashboard`。GitHub 仓库变量 `VERCEL_ENABLED=true`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID` 和仓库密钥 `VERCEL_TOKEN` 开启 Vercel 工作流。页面展示发布流程，生产验收回执保留在私有渠道。
