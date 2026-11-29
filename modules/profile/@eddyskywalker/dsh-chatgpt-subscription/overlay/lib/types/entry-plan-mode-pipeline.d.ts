/**
 * 「计划模式管线」的宿主入口 —— 本包**第三个** loader 行（组件）。
 *
 * 调度模式（dispatch preset）的治理路径接线顺序是「L2-Governed → R-G 澄清访谈收敛 → 规划 → 派发」。
 * 澄清访谈收敛之后，主代理需要**显式进入**计划模式，把「只是进入」与「下一步
 * 才开始探索并出计划」分开，否则模型会把进入与出计划压在同一步里，计划就变成
 * 了没有探索的猜测。放弃规划时同样需要一个明确的出口。
 *
 * 这一行因此只做两件事，各对应一个模型侧工具（工具名是冻结契约的一部分）：
 *
 * 1. `ENTER_PLAN_MODE_TOOL` —— `ctx.planMode.set(agent, true)`，返回给模型的
 *    文本把「本步只完成进入」讲清楚；
 * 2. `LEAVE_PLAN_MODE_TOOL` —— `ctx.planMode.set(agent, false)`，语义是
 *    **放弃规划、不交计划**，并且必须说清它不是审批出口。
 *
 * 审批出口是 `exit_plan_mode`，这一行**不注册**它、不替换它：在 dispatch preset 里
 * 它由本包 fork 的 plan-mode 服务注册（`src/entry-plan-mode.ts`），在别的 preset 里
 * 由 harness 官方实现注册；重复注册同名工具会让宿主启动失败。
 *
 * ## 与 fork 的协调：**两参调用是刻意的**
 *
 * fork 的 `set(agent, active, options?)` 接受第三个参数 `{ narrate: false }`，用来
 * 压制「用户切换了模式」那句尾部通知；但这一行**不传**它，原因有两条：
 *
 * 1. 那句通知是部署指引唯一的投递口。fork 把 `section` 放在尾部通知里（system 段
 *    保持恒定才有零缓存重建），压掉它就等于压掉整个计划模式指引；
 * 2. 老代/官方实现只认两个参数，多给的那个被静默忽略。两参调用在三种服务上都是
 *    正确行为，不需要按代次分支。
 *
 * 官方实现在「进入那一步」会把动态 `plan:policy` 段与 `exit_plan_mode` 一起塞进
 * 请求，那一步的前缀重建无法避免；fork 把 system 段摘掉、把 `exit_plan_mode` 无条件
 * 注册，于是这一行在 fork 上进入/离开都不再换来一次重建。这一行本身不参与那件事，
 * 只负责「进入」与「放弃」两个模型侧动作。
 *
 * ## 静态 `inject` 留空，注册等运行时的 `ctx.inject()`
 *
 * 静态 `inject` 与运行时 `ctx.inject()` 不是一回事：静态 `inject` 缺服务等于
 * **整行挂不上**（preset 解析失败），而这一行必须能挂在没装 agent-loop、也没有
 * 计划模式的宿主上；所以静态 `inject` 保持 `[]`，两个工具的注册改由 `apply()`
 * 里的 `ctx.inject(['planMode'], …)` 在服务到达时驱动。服务永不到达 = 安静地
 * 零注册，preset 里别的行照常挂载。
 *
 * ## 计划模式服务的多代形状
 *
 * `@deepseek-ai/dsh-plan-mode` 不在本包的依赖里（也不该在：用户装不装它不该由
 * 本包决定），所以**顶层不 import 它**，只按结构探测 `ctx.get('planMode')`：
 * `set(agent, active)` 从 0.2.x 起返回 `'committed' | 'queued' | 'cancelled' |
 * 'noop'`，更老或更新一代的返回值一律按字符串原样转述，不做断言。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/plan-mode-pipeline
 */
import type { Context } from '@deepseek-ai/cordis';
/** Loader 行名；preset 里的行 id 与模块说明符另由 preset 文件决定。 */
export declare const name = "dsh-chatgpt-subscription-plan-mode-pipeline";
/**
 * 静态 `inject` 为空，这一行**不因缺服务而挂不上**。
 *
 * 空数组不等于「不等任何东西」：等 `planMode` 发生在 `apply()` 里的运行时
 * `ctx.inject(['planMode'], …)`，服务一到就注册两个工具，永不到达就零注册。
 * `tools`、`agents` 仍在调用时用 `ctx.get()` 探测。两者都不影响 preset 里其他行
 * 的挂载。
 */
export declare const inject: string[];
/** 进入计划模式的工具名。冻结契约的一部分，不要改动。 */
export declare const ENTER_PLAN_MODE_TOOL = "enter_plan_mode";
/** 放弃规划（不交计划）的工具名。冻结契约的一部分，不要改动。 */
export declare const LEAVE_PLAN_MODE_TOOL = "leave_plan_mode";
/**
 * 真正的审批出口。这一行只**提及**它，不注册、不替换、不代理。
 *
 * harness 的 plan-mode 服务自己把它按「本步是否处于计划模式」逐步准入（见
 * `packages/plan/plan-mode/src/index.ts`），这里再注册一份同名工具会让宿主
 * 启动直接失败。
 */
export declare const APPROVAL_EXIT_TOOL = "exit_plan_mode";
/** 开关键名。冻结契约的一部分：profile、设置卡片与新入口共用这一个键。 */
export declare const SETTINGS_KEY = "planModePipeline";
/** 这一行报错的错误码。 */
export type PlanModePipelineErrorCode = 
/** `exec.agent` 是 undefined：拿不到调用方，既读不了存活根也切不了模式。 */
'CALLER_MISSING'
/** 调用方不是这个 id 当前登记的那个存活 agent（会话已结束或已被替换）。 */
 | 'CALLER_NOT_LIVE'
/** 调用方是子代理：决定要带回调度者，不能在这里自行进/出计划模式。 */
 | 'DELEGATED_CALLER'
/** 计划模式服务在这一行**挂载之后**消失了（重载/拆除）。 */
 | 'PLAN_MODE_UNAVAILABLE';
/**
 * 这一行的结构化错误。
 *
 * 不 extends harness 的 `HarnessError`：那个基类在更老的代上不一定存在，而错误码
 * 只需要一个字符串字段就够调用方判断。
 */
export declare class PlanModePipelineError extends Error {
    /** 稳定错误码，供调度者/测试判断分支。 */
    readonly code: PlanModePipelineErrorCode;
    /**
     * @param message - 给模型看的完整文案。
     * @param code - 稳定错误码。
     */
    constructor(message: string, code: PlanModePipelineErrorCode);
}
/**
 * 由核心入口在挂载时调用，把 `planModePipeline` 的读取面交给这一行。
 *
 * 幂等：重复递交以最后一次为准（核心行重挂时活引用会换一份新的）。
 * @param read - 每次调用都重读当前开关值（活引用：设置保存后下一步生效）。
 */
export declare function attachPlanModePipelineSettings(read: () => boolean): void;
/**
 * 当前开关值，默认**开启**。
 *
 * 与「进展更新」行刻意不同的一点：那边在没有设置时**等**（用一个写死的默认值
 * 假装在跑会让「设置显示打开」与「实际没挂」同时成立）。这里不能等——这一行挂在
 * **preset** 里，按会话挂载；核心行若被用户单独关掉，等下去的结果是这一行静默地
 * 一个工具都不注册，而设置面板上根本不存在一个「关掉的开关」供人对账。所以缺设置
 * 时按默认值（开）工作。
 *
 * @returns 开关是否打开。
 */
export declare function readPlanModePipelineEnabled(): boolean;
/** 一个可能被 loader 解析成活引用（`{ get() }`）的配置字段。 */
interface ConfigRef<T> {
    /** 读取当前已提交的值。 */
    get(): T | undefined;
}
/** 配置字段：活引用或普通值。 */
export type PlanModePipelineConfigField<T> = ConfigRef<T> | T | undefined;
/** 核心行交给本模块的配置形状（只取本模块认识的那一个字段）。 */
export interface PlanModePipelineConfigFields {
    /** 计划模式管线总开关。 */
    planModePipeline?: PlanModePipelineConfigField<boolean>;
}
/**
 * 把核心行的配置解析成开关值。
 *
 * 沿 volatile 活引用取当前值，所以设置保存后立刻生效。
 * @param config - 核心入口收到的插件配置（活引用或普通值）。
 * @returns 是否启用；缺省与非法值都按默认值（开）处理。
 */
export declare function resolvePlanModePipelineEnabled(config?: PlanModePipelineConfigFields): boolean;
/**
 * `enter_plan_mode` 的模型侧描述。
 *
 * **刻意压到 380 字符以内。** 工具描述与 system 段一样，每一步都随请求重发，是计划
 * 模式期间**每一步都在付**的常驻开销（Kimi 线路按内容前缀命中，进入计划模式那一步
 * 工具表一变，前缀必然重建一次；但重建之后，每一步还要为这些字节付输入费）。所以
 * 这里只留「能不能调用」的四条判定：只有调度模式用；只有 L2-Governed 且 R-G 访谈收敛后才可
 * 调用；进入这一步**只完成进入**；L0/L1/L2-Clear 或访谈未收敛时不得调用。
 *
 * 探索纪律、决策完备清单、`exit_plan_mode` 唯一最后调用、打回循环都搬到
 * `enterResultText()` 的工具返回里：工具结果是**末尾追加**，不破坏前缀，且比描述便宜。
 */
export declare const ENTER_DESCRIPTION: string;
/**
 * `leave_plan_mode` 的模型侧描述。
 *
 * 同样压短（≤ 220 字符），只留两条别人替代不了的：它不是审批出口（审批出口是官方的
 * `exit_plan_mode`）；只在用户**明确**表示不做计划时用。
 */
export declare const LEAVE_DESCRIPTION: string;
/** 一次切换的结果，canonical JSON（冻结契约的一部分）。 */
export interface PlanModeTransitionResult {
    /** 切换之后模型是否处于计划模式（`disabled` 时是 false）。 */
    active: boolean;
    /** 服务报告的动作，或这一行的 `disabled`。 */
    transition: string;
}
/**
 * 挂载「计划模式管线」这一行。
 *
 * 注册**由服务到达驱动**：`ctx.inject(['planMode'], …)` 在计划模式服务可用时调
 * `registerTools`。服务永不到达（老代 harness、或部署方没在这一行所在组里装
 * plan-mode）时零注册、不抛错，preset 照常挂载。
 *
 * ## 为什么不是「apply 时探测一次」
 *
 * cordis 里**行序 ≠ apply 顺序**：本行静态 `inject` 为空，会被立即 apply；同组里
 * 排在它前面的 plan-mode 行要等 tools/systemPrompt/sessionProjections/agents 到齐
 * 才 apply。于是「apply 时探测一次」总是先跑，`ctx.get('planMode')` 必然 undefined，
 * 零注册看起来像降级成功，实际是把两个工具永久摘掉了。改成等服务到达再注册后，
 * 两行谁先挂都不影响。
 * @param ctx - 这一行自己的上下文（agent plane：每个会话一份）。
 */
export declare function apply(ctx: Context): void;
/**
 * `enter_plan_mode` 返回给模型的正文——计划模式期间**详细指引的唯一常驻落点**。
 *
 * 为什么搬到这里：工具描述与 system 段每一步都随请求重发，而工具结果是**末尾追加**，
 * 不改变已发前缀。所以探索纪律、决策完备清单、`exit_plan_mode` 作为该轮唯一且最后
 * 的调用、打回循环、批准前不实施，全部放在这里——进入之后的每一步都还看得到它，
 * 而代价只付一次。
 *
 * 体量上限由 test/plan-mode-pipeline.test.ts 断言：正常分支正文 ≤ 1400 字符。
 * @param result - 切换结果。
 * @returns 模型看到的文本。
 */
export declare function enterResultText(result: PlanModeTransitionResult): string;
/**
 * `leave_plan_mode` 返回给模型的正文。
 * @param result - 切换结果。
 * @returns 模型看到的文本。
 */
export declare function leaveResultText(result: PlanModeTransitionResult): string;
export {};
//# sourceMappingURL=entry-plan-mode-pipeline.d.ts.map