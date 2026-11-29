/**
 * @linxin666/dsh-witness — Host 加载入口。
 *
 * 组装顺序（对齐 task-board / dsh-ssh 的宿主惯例）：
 *   1. mountOnce 幂等护栏（loader 重复注入时只生效一次）；
 *   2. 构造 WitnessHostService 并挂进 Fiber（卸载时 dispose）；
 *   3. 注册 HTTP/SSE 路由（回环 + 同源围栏）；
 *   4. 安装设置命名空间，按 enabled 开关联动系统提示声明与路由可用性。
 *
 * 本插件对主 agent 的唯一"可见性"是可选的系统提示声明段（GUIDANCE），
 * 不注册任何模型工具 —— witness 的能力面只服务于 Web 面板。
 */

import { mountOnce } from './invariant.js'
import { WitnessHostService } from './service.js'
import { makeWitnessRoutes } from './routes.js'
import { Config, WITNESS_SETTINGS_NAMESPACE } from './config.js'
import { errorText } from './protocol.js'

/** 系统提示里本声明段的排序。 */
const SECTION_ORDER = 210

/**
 * 模型可见的插件声明（风格对齐全家桶其它插件的 GUIDANCE）。
 */
export const WITNESS_GUIDANCE = '本机已安装 dsh-witness 插件（DSH Web GUI 的只读旁路观察员）：侧边栏「Witness」入口打开独立聊天面板。能力：由一个永久只读的智能体读取当前会话日志（差分增量同步 + 分层压缩摘要 + 大块内容落盘占位）与项目文件，回答关于项目开发现状的问题；支持 /compact、/clear、/status、/help 斜杠命令，且仅作用于 witness 自身上下文。它不注册任何模型工具、不写任何项目文件或会话日志、不影响主 agent 工作流。在 dsh_witness 仓库统一维护。用户提到「Witness / 观察员 / 旁路会话」时即指本插件，请据此协作。'

/** 硬依赖服务：缺任一则插件进入等待直到出现。 */
export const inject = ['systemPrompt', 'sessions', 'webServer', 'llm', 'agentDefaultModel', 'settings']

/**
 * 判断请求是否来自可信来源：回环 socket 且带浏览器同源标记。
 * 与 task-board 同思路的轻量版（不支持反向代理白名单；witness 无此需求）。
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
function isTrustedWitnessRequest(req) {
  // 浏览器同源标记：same-origin fetch 或携带 Origin 头。
  const site = req.headers['sec-fetch-site']
  const hasOrigin = typeof req.headers.origin === 'string'
  if (!(site === 'same-origin' || hasOrigin)) return false
  // 回环判定：IPv4/IPv6 回环地址段。
  const remote = req.socket?.remoteAddress ?? ''
  if (!(remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1')) return false
  return true
}

/**
 * 插件应用入口。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown> | undefined} config loader 应用 schema 默认后的配置。
 */
export const apply = mountOnce('@linxin666/dsh-witness', applyImpl)

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown> | undefined} config
 */
function applyImpl(ctx, config) {
  const service = new WitnessHostService({
    sessions: ctx.sessions,
    llm: ctx.llm,
    agentDefaultModel: ctx.agentDefaultModel,
    getConfig: () => current(),
  })

  // 路由注册：任一失败回滚全部并上抛（让 loader 明确报告）。
  ctx.effect(() => {
    const disposers = []
    try {
      for (const route of makeWitnessRoutes({ service, trustedRequest: isTrustedWitnessRequest })) {
        disposers.push(ctx.webServer.register(route))
      }
    } catch (error) {
      for (const dispose of disposers) dispose()
      throw error
    }
    return () => {
      for (const dispose of disposers.splice(0)) dispose()
      service.dispose()
    }
  }, 'dsh-witness: routes and service')

  // 设置联动：enabled 关闭时撤下系统提示声明（路由保留但 ask 返回禁用错误）。
  let current = () => config ?? {}
  /** @type {(() => void) | undefined} */
  let disposeSection
  const sync = () => {
    if (disposeSection !== undefined) {
      disposeSection()
      disposeSection = undefined
    }
    const active = current().enabled !== false && current().announceToAgent !== false
    if (!active) return
    disposeSection = ctx.systemPrompt.section({
      name: 'plugin:dsh-witness',
      order: SECTION_ORDER,
      text: WITNESS_GUIDANCE,
    })
  }

  try {
    // DSH 0.1.7 exposes active plugin Config schemas through SettingsForms.
    // The loader reapplies this plugin when its configuration changes.
    ctx.effect(() => ctx.settings.configure({ auto: true }, ctx.fiber), 'dsh-witness: settings form')
  } catch (error) {
    console.warn('[dsh-witness] settings surface unavailable:', errorText(error))
  }
  sync()
}

export { Config, WITNESS_SETTINGS_NAMESPACE }
