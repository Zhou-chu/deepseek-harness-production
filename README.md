# DeepSeek Harness 生产基线

运行版本为 `0.2.2-rc.5`。`runtime/` 保存 npm 锁文件。`modules/runtime/` 和 `modules/profile/` 按 npm 包记录版本与文件校验值，需要版本控制的本地改动保存在对应模块的 `overlay/`。`profile/` 保存插件锁文件和 pnpm 补丁。插件配置、凭据、会话、归档索引正文、缓存和日志保存在台式机。`modules/desktop/gtep-native-history/` 保存生产已有的历史分页桥接代码。

## 发布

GitHub Actions 在 Windows 生成锁定版本的运行时，校验各模块，运行单元测试和 Playwright，再为 `main` 的成功推送发布 `desktop-release`。测试使用合成会话和真实 Harness WebUI。生产验收使用台式机上已有的 GTEP 历史，结果保存在本机。

台式机的 `DSH GitHub CD` 计划任务每五分钟检查一次最新的 `main`。部署脚本通过 GitHub CLI 核对提交和工作流结果，只读取该构建的发布包。文件更新前先在独立目录用本机保留的生产会话副本验证侧栏和 GTEP，同时检查活动会话并备份旧文件。发布后从生产 WebUI 点开 GTEP，向前加载三页，检查 Markdown、表格、代码块、工具调用和 256 MiB 上限。验收失败时恢复文件、启动旧版并检查历史读取。相同文件的初始基线只检查生产分页接口和回放上限。

生产回执和备份位于 `E:/DeepSeekHarness-3199/operations/github-cd/`。修改模块时更新对应 `module.json` 中的 `overlays` 校验值。更换 npm 包版本、迁移配置或移除已管理的文件需要显式调整版本和迁移规则。已回滚的侧栏候选补丁可单独做好回归之后通过 PR 提交。

GitHub Actions 无法分配 runner 时，仓库所有者可以在台式机运行 `ops/local-release.ps1`。它校验本地提交和 GitHub 的 `main` 一致，执行相同的测试，发布私有 Release 并写入提交状态。部署任务同时核对状态发布者、标签提交和发布包内容。该备用方式需要在本机启动验证。

## 观测与发布页

Sentry 接收部署结果和回滚事件。将项目 DSN 保存在台式机的 `secrets/sentry-dsn` 或 `DSH_SENTRY_DSN`。上报字段只包含构建提交、阶段和结果。

Vercel 项目的根目录为 `dashboard`。GitHub 仓库变量 `VERCEL_ENABLED=true`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID` 和仓库密钥 `VERCEL_TOKEN` 开启 Vercel 工作流。页面展示发布流程，生产验收回执保留在私有渠道。
