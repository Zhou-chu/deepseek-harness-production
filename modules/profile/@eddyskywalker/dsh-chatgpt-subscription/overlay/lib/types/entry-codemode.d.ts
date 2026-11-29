/**
 * Code Mode 预设行 —— 本包自己的「原生工具 + 程序传输」呈现方式。
 *
 * 这一行挂在 `dispatch` 预设里（见 presets/dispatch/agent.cordis.yml 与 src/host/agent-preset.ts），
 * 因此它注册的工具、它选中的 executor、它提供的提示词段都属于**这个预设的会话**，其它预设
 * 完全不受影响。
 *
 * ## 它替掉了什么
 *
 * 内核的 `ptc` 呈现方式只把 `run_code` 交给模型，其余工具一律硬拒（UNKNOWN_TOOL），
 * `standard` 又完全没有程序传输——「原生工具 + 程序」这个组合在内核里表达不出来。本行用
 * `standard` 的原生工具面 + 自己的 `code_run` 把这个组合重建，再把预设清单以外的工具
 * 挡在上下文之外，只留程序内可达。
 *
 * ## 四件事
 *
 * 1. 注册发现工具（list / search / describe / debug）；
 * 2. 注册程序传输工具 `code_run`；
 * 3. 选一个执行器：`describe()` 丢掉预设清单以外的名字，`execute()` 派发前拒绝模型直呼，
 *    其余整批委托给内核原生执行器（完整策略 / 审批 / post-execute 管线）；
 * 4. 提供**恒定**的 Code Mode 说明段，替换内核那份 SDK 声明段。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/codemode
 */
import { type CodemodeConfig } from './host/codemode/rules.ts';
/** Cordis 插件名。 */
export declare const name = "codemode";
/** 依赖的服务。 */
export declare const inject: string[];
/**
 * 装配本行。
 *
 * @param ctx - 预设作用域上的行上下文。
 * @param config - 行配置（{@link CodemodeConfig}）。
 */
export declare function apply(ctx: unknown, config?: CodemodeConfig): void;
//# sourceMappingURL=entry-codemode.d.ts.map