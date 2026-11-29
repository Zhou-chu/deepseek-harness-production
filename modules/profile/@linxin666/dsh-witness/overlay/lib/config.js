/**
 * @linxin666/dsh-witness — 插件配置 schema 与默认值。
 *
 * 配置有三个来源（优先级从低到高）：
 *   1. 本文件 DEFAULTS；
 *   2. cordis.patch.yml 组合行里的 `config:` 块（loader 会用 schema 校验并补默认值）；
 *   3. Web 设置界面写入 `dsh-witness` 设置命名空间的实时值
 *      （installSettingsSection 挂接后生效，无需重启）。
 */

import z from 'schemastery'

/** 设置命名空间：Host 的 installSettingsSection 与 Client 的设置卡片共用。 */
export const WITNESS_SETTINGS_NAMESPACE = 'dsh-witness'

/**
 * 解析后的完整配置形状（所有字段必有值；loader/resolveWitnessConfig 保证）。
 * @typedef {object} WitnessConfig
 * @property {boolean} enabled 总开关：关闭时路由仍注册但一律返回禁用错误。
 * @property {boolean} announceToAgent 是否在主 agent 系统提示里声明本插件存在。
 * @property {string} provider witness 模型路由 provider；空串 = 用部署默认模型。
 * @property {string} model witness 模型路由 model id；空串 = 用部署默认模型。
 * @property {number} maxContextTokens 单次请求总上下文预算（估算 token）。
 * @property {number} windowBudgetTokens 最近活动窗口（逐字保留）的预算。
 * @property {number} digestBudgetTokens 滚动摘要层（L1）的预算上限。
 * @property {number} chatBudgetTokens witness 对话历史逐字保留的预算。
 * @property {number} spillThresholdChars 单条叶子内容超过该字符数即落盘占位。
 * @property {number} maxAgentSteps 单次提问内允许的工具循环步数上限。
 * @property {number} answerMaxTokens 单步输出的 token 上限（含推理型模型的思考 token）。
 * @property {number} maxReadFileBytes 单次 read_file 返回的最大字节数。
 * @property {number} requestTimeoutMs 单次提问端到端超时（含全部工具循环）。
 * @property {number} maxTimelineEntries 状态文件中时间线条目的硬上限（防膨胀）。
 * @property {number} summarizerRetries 摘要 LLM 瞬态失败的额外重试次数（指数退避）。
 * @property {readonly string[]} extraIgnoreDirs 文件遍历时额外忽略的目录名。
 */

/** 全部字段的缺省值（也是 schemastery 各字段的 .default）。 */
export const DEFAULTS = Object.freeze({
  enabled: true,
  announceToAgent: true,
  provider: '',
  model: '',
  maxContextTokens: 32_000,
  windowBudgetTokens: 16_000,
  digestBudgetTokens: 4_000,
  chatBudgetTokens: 8_000,
  spillThresholdChars: 3_000,
  maxAgentSteps: 6,
  answerMaxTokens: 32_000,
  maxReadFileBytes: 65_536,
  /** 流式停滞判死窗口：连续 N 毫秒收不到任何分块（含思考增量）才中止。 */
  idleTimeoutMs: 15_000,
  /** 僵死任务回收阈值：任务连续 N 毫秒无任何活动（心跳）即视为幽灵并回收，避免 busy 锁永久卡死。 */
  maxJobIdleMs: 180_000,
  /** 已废弃：整体时长上限会掐死思考型模型的正常推理；由 idleTimeoutMs 取代，仅为兼容保留。 */
  requestTimeoutMs: 240_000,
  maxTimelineEntries: 4_000,
  /** 摘要 LLM 瞬态失败（503/停滞/断连）的额外重试次数；0 = 一次失败立即降级。 */
  summarizerRetries: 2,
  extraIgnoreDirs: [],
})

/** Loader 读取组合行 config 时校验用的 schema（字段语义见 WitnessConfig）。 */
export const Config = z.object({
  enabled: z.boolean().default(DEFAULTS.enabled),
  announceToAgent: z.boolean().default(DEFAULTS.announceToAgent),
  provider: z.string().default(DEFAULTS.provider),
  model: z.string().default(DEFAULTS.model),
  maxContextTokens: z.number().min(4_000).max(1_000_000).default(DEFAULTS.maxContextTokens),
  windowBudgetTokens: z.number().min(500).max(200_000).default(DEFAULTS.windowBudgetTokens),
  digestBudgetTokens: z.number().min(200).max(100_000).default(DEFAULTS.digestBudgetTokens),
  chatBudgetTokens: z.number().min(200).max(100_000).default(DEFAULTS.chatBudgetTokens),
  spillThresholdChars: z.number().min(200).max(1_000_000).default(DEFAULTS.spillThresholdChars),
  maxAgentSteps: z.number().min(1).max(24).default(DEFAULTS.maxAgentSteps),
  answerMaxTokens: z.number().min(200).max(65_536).default(DEFAULTS.answerMaxTokens),
  maxReadFileBytes: z.number().min(1_024).max(4_194_304).default(DEFAULTS.maxReadFileBytes),
  /** 已废弃（由 idleTimeoutMs 取代），仅为旧配置兼容保留。 */
  requestTimeoutMs: z.number().min(1_000).max(3_600_000).default(DEFAULTS.requestTimeoutMs),
  idleTimeoutMs: z.number().min(1_000).max(600_000).default(DEFAULTS.idleTimeoutMs),
  maxJobIdleMs: z.number().min(30_000).max(3_600_000).default(DEFAULTS.maxJobIdleMs),
  maxTimelineEntries: z.number().min(100).max(100_000).default(DEFAULTS.maxTimelineEntries),
  summarizerRetries: z.number().min(0).max(6).default(DEFAULTS.summarizerRetries),
  extraIgnoreDirs: z.array(z.string()).default(DEFAULTS.extraIgnoreDirs),
})

/**
 * 把部分配置补全为完整配置（测试与内部兜底用；正常路径由 loader 完成）。
 * @param {Partial<WitnessConfig> | undefined} partial
 * @returns {WitnessConfig}
 */
export function resolveWitnessConfig(partial) {
  return Config({ ...DEFAULTS, ...(partial ?? {}) })
}
