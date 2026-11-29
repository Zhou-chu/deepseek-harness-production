/**
 * 「计划模式」服务 —— ctx.planMode 的 **fork**（本包在 dispatch preset 里替换
 * harness 官方的 @deepseek-ai/dsh-plan-mode）。
 *
 * ## 为什么必须 fork
 *
 * 官方实现的动态 plan:policy 段在进入/离开计划模式时翻转；exit_plan_mode 也带
 * { when } 逐步准入。0.2.2 起工具在首次进入后会持续保留，减少了后续切换的工具表
 * 变化，但首次准入与 system 段变化仍会重建 native tools 与 PTC tools:sdk 的前缀缓存。
 *
 * Kimi 线路按内容前缀命中，这两次重建是**计划模式必经**的固定税。这个 fork 把税
 * 取消掉，靠的是同一个观察：**末尾追加不破坏前缀**。
 *
 * ## 三个决定（每一个都对应上面一处重建）
 *
 * 1. **不注册任何动态 system 段。** system 段在整个会话里逐字节恒定。
 * 2. **exit_plan_mode 无条件注册。** 没有 { when }，它从会话第一步就在工具表里，
 *    进出计划模式都不改工具表；「只在计划模式可用」由 execute 里的 loggedActive
 *    判定执行（报错文案与官方一致）。代价是每一步多带一个工具声明，收益是
 *    native / PTC 两侧零重建。
 * 3. **部署方的 section 走尾部用户消息**（agent/pre-step 的 decision.messages，
 *    无回合时走 agent.inject），一次进入只投一次。手册性指引留在 enter_plan_mode
 *    的工具返回里（见 entry-plan-mode-pipeline.ts）。
 *
 * ## 第四件事：回合结束时的提醒（也不进前缀缓存）
 *
 * 计划模式里模型讲完一段话就收尾（`finish: stop`、零工具调用）时，宿主不会替它做任何
 * 事：那一回合就停在那里，直到人去催「确认呢」。`installPlanModeExitReminder` 在
 * `llm/stream` 上认一次**已完成、只有可见文本、零工具调用**的对话请求，在 agent 空闲
 * 之后补一条尾部消息（`createPlanNotice`），让模型自己选 `exit_plan_mode` /
 * `ask_user_question` / `leave_plan_mode`。它同样不注册 system 段、不动工具表，所以和
 * 上面三个决定一样零缓存漂移；cap 是每条连续收尾一条。
 *
 * ## 与官方实现的其余差别一律是「代次协商」，不是功能裁剪
 *
 * - plan 投影的 stateVersion 在 0.2.1-rc.5 及更早是 3（无 entered），0.2.2-alpha
 *   起是 4（含 entered）。sessionProjections.register 对同一个 key 的版本不一致是
 *   **硬失败**，而同一个宿主里另一个 preset 可能已经注册过它，所以这里先按 4 注册，
 *   失败时读错误里的 already registered at stateVersion N 用那个版本重试一次。
 * - register() 在旧代是同步的、状态要经 ctx.sessionProjections.stateOf() 读；新代
 *   返回可 await 的 ProjectionHandle。两种形状都在下面接住。
 * - 没有 sessionProjections（老代宿主）时退回进程内 WeakMap：计划模式照常可用，
 *   只是不随会话日志持久化。
 *
 * ## 不能 import 的东西
 *
 * @deepseek-ai/dsh-plan-mode / dsh-agent / dsh-session / dsh-commands /
 * dsh-user-questions / dsh-session-projection 都不在本包 peerDependencies 里，所以
 * 顶层**不 import 它们**，只按结构探测：ctx.get('sessionProjections')、
 * ctx.get('userQuestions')、ctx.get('tools')、ctx.get('agents')、ctx.get('commands')。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/plan-mode
 */
import { Service } from '@deepseek-ai/cordis';
import type { Context } from '@deepseek-ai/cordis';
import { HarnessError } from '@deepseek-ai/dsh-llm';
/** 组件行名；preset 里的行 id 与模块说明符另由 preset 文件决定。 */
export declare const name = "dsh-chatgpt-subscription-plan-mode";
/** 模型侧审批出口的工具名。冻结契约的一部分，不要改动。 */
export declare const EXIT_PLAN_MODE = "exit_plan_mode";
/** 官方实现用来承载计划指引的 prompt 段名（这个 fork 刻意**不注册**它）。 */
export declare const PLAN_POLICY_SECTION = "plan:policy";
/** plan 投影的 key。跨 preset 共享，不能改名。 */
export declare const PLAN_PROJECTION_KEY = "plan";
/** 会话日志里记录计划模式开关的事件类型（与官方同名，投影可互换折叠）。 */
export declare const PLAN_MODE_EVENT = "plan/mode";
/** 最新一代的投影状态版本（0.2.2-alpha 起：含 entered）。 */
export declare const PLAN_STATE_VERSION = 4;
/** 旧一代（≤0.2.1-rc.5）的投影状态版本：没有 entered。 */
export declare const LEGACY_PLAN_STATE_VERSION = 3;
/** 审批问题在答案里的 id。 */
export declare const REVIEW_ID = "plan-review";
/** 审批问题「批准」选项的文案。 */
export declare const APPROVE_LABEL = "Approve";
/** 审批问题「继续规划」选项的文案。 */
export declare const KEEP_PLANNING_LABEL = "Keep planning";
/** 尾部通知消息的来源 kind（本包自有，见下方 MessageSourceMap 增补）。 */
export declare const PLAN_NOTICE_SOURCE_KIND = "plan-mode-notice";
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** 本 fork 在 agent/pre-step 末尾追加的计划模式提示（不是新的用户回合）。 */
        'plan-mode-notice': {
            kind: 'plan-mode-notice';
        } & {
            form?: 'notice';
            summary?: string;
        };
    }
}
/**
 * 计划模式可路由错误码，与 `@deepseek-ai/dsh-plan-mode` 保持同一契约：
 * - `PLAN_NOT_ACTIVE`：当前会话未处于计划模式；
 * - `PLAN_REVIEW_INTERRUPTED`：审批等待期间计划模式服务被重载；
 * - `PLAN_REVISION_REQUESTED`：用户要求继续规划；
 * - `PLAN_STATE_UNAVAILABLE`：计划投影读取器尚未就绪。
 */
export type PlanModeErrorCode = 'PLAN_NOT_ACTIVE' | 'PLAN_REVIEW_INTERRUPTED' | 'PLAN_REVISION_REQUESTED' | 'PLAN_STATE_UNAVAILABLE';
/** 计划模式结构化错误（基于全世代通用的 `HarnessError`）。 */
export declare class PlanModeError extends HarnessError {
    readonly code: PlanModeErrorCode;
    constructor(message: string, code: PlanModeErrorCode, options?: ErrorOptions);
}
/** 部署方配置：一段计划模式指引。字段集与官方完全一致。 */
export interface PlanModeConfig {
    /** 计划模式生效时交给模型的指引正文（这个 fork 走尾部消息，不进 system 段）。 */
    section: string;
}
/**
 * 校验部署方配置。缺失、空白、类型不符与未知字段都在**挂载时**失败，而不是被忽略。
 * @param config - 原始插件配置。
 * @returns 一份脱离入参的校验后配置。
 * @throws {Error} 判定与文案与官方一致，便于既有部署配置与测试直接迁移。
 */
export declare function resolveConfig(config: PlanModeConfig): PlanModeConfig;
/** plan 投影的宿主状态。字段与官方 0.2.2-alpha 起一致（entered 见 stateVersion）。 */
export interface PlanUnitState {
    /** 已记录的计划模式开关。 */
    active: boolean;
    /** 尚未落到日志的选择目标；没有未决选择时是 null。 */
    wanted: boolean | null;
    /** 最近一次 /plan 命令等待配对结算的记录。 */
    running: {
        commandId: string;
        wanted: boolean;
    } | null;
    /** 最近一次 request/header 时的 active 值；尚未发过请求时是 null。 */
    activeAtLastHeader: boolean | null;
    /** 本会话是否曾经进入过计划模式。 */
    entered: boolean;
}
/** plan 投影的线上视图（客户端只读这两个字段）。 */
export interface PlanProjectionView {
    /** 正生效的计划模式。 */
    active: boolean;
    /** 有一个尚未生效的选择。 */
    pending: boolean;
}
/** 投影折叠时读到的事件形状（不绑定 @deepseek-ai/dsh-session 的类型）。 */
export interface PlanEventLike {
    /** 事件类型。 */
    readonly type: string;
    /** 事件数据。 */
    readonly data?: unknown;
}
/** 一个投影定义（结构化类型，不 import @deepseek-ai/dsh-session-projection）。 */
export interface PlanProjectionDefinition {
    /** 投影 key。 */
    key: string;
    /** 持久化缓存的失效版本。 */
    stateVersion: number;
    /** 状态校验 schema（必须同时接受 v3 与 v4 的已存行）。 */
    stateSchema: {
        parse(value: unknown): PlanUnitState;
    };
    /** 空日志的初始状态。 */
    init(): PlanUnitState;
    /** 纯折叠：一条已提交事件 -> 新状态（无关事件原样返回同一个引用）。 */
    apply(state: PlanUnitState, event: PlanEventLike): PlanUnitState;
    /** 客户端视图。 */
    wire: {
        /** 视图校验 schema。 */
        viewSchema: {
            parse(value: unknown): PlanProjectionView;
        };
        /** 状态 -> 视图。 */
        view(state: PlanUnitState): PlanProjectionView;
    };
}
/**
 * 造一份 plan 投影定义。
 *
 * 折叠逻辑与官方逐句等价：/plan 命令的生命周期（command/run -> command/done）、
 * plan/mode 整值记录、request/header 记下「上一次告诉模型的模式」。等价是硬要求：
 * 同一个宿主里另一份定义可能已经按别的 stateVersion 注册了同一个 key，两边折叠出的
 * 状态必须是同一个东西，共享才安全。
 * @param stateVersion - 投影状态版本，默认最新一代（4）。冲突时用冲突方的版本重试。
 * @returns 投影定义。
 */
export declare function createPlanProjectionDefinition(stateVersion?: number): PlanProjectionDefinition;
/** 最新一代（stateVersion 4）的 plan 投影定义。 */
export declare const planProjectionDefinition: PlanProjectionDefinition;
/** agent 里本模块会读的部分。 */
interface AgentLike {
    /** 会话记录。 */
    readonly session?: unknown;
    /** 把一个尾部消息塞进本会话（无回合时用）。 */
    inject?(message: unknown): void;
    /** 把一条用户消息推进回合（/plan 带正文时用）。 */
    steer?(message: unknown): void;
}
/** 一次切换的四个动作（冻结契约的一部分）。 */
export type PlanTransition = 'committed' | 'queued' | 'cancelled' | 'noop';
/** 一次切换的可选参数。 */
export interface PlanSetOptions {
    /**
     * 是否补一条尾部通知。省略即 true（/plan 命令、用户点击都要那句说明）；
     * false 只给「工具结果已经把话说完了」的调用方用。
     */
    narrate?: boolean;
}
/**
 * ctx.planMode 的实现。
 *
 * 一个会话一份（agent plane），所以内部所有状态都按会话/agent 分桶：待投递选择按
 * 会话 WeakMap，投影句柄一份（投影本身按会话折叠），内存兜底状态按会话 WeakMap。
 */
export declare class PlanModeController extends Service {
    /**
     * 依赖：tools 注册审批出口，sessionProjections 折叠状态，agents 读回合边界。
     *
     * **故意不含 systemPrompt** —— 这个 fork 一个 prompt 段都不注册，system 段在
     * 整个会话里逐字节恒定，进出计划模式都不重建前缀缓存。
     */
    static inject: string[];
    /** 校验后的部署指引，只经尾部消息投递。 */
    private readonly section;
    /** plan 投影的读面；没有投影服务时 undefined。 */
    private planProjectionHandle;
    /** 尚未落到日志的选择，按会话。 */
    private readonly pendingIntents;
    /** 没有投影服务时的内存状态兜底（计划模式照常可用，只是不持久化）。 */
    private readonly memoryStates;
    /** 服务在自己脚下被卸载：此时批过的计划不能再被追加，必须让模型重新呈交。 */
    private disposed;
    /**
     * @param ctx - 宿主上下文。
     * @param config - 部署配置（默认空 section，会在挂载时被 resolveConfig 拒绝）。
     */
    constructor(ctx: Context, config?: PlanModeConfig);
    /**
     * 挂载主体：注册投影、订阅 pre-step、注册审批出口与 /plan 命令。
     *
     * 顺序有讲究：投影先就位，pre-step 与 exit_plan_mode 才能读到状态。
     * @returns 挂载完成（投影注册可能是异步的）。
     */
    protected [Service.init](): Promise<void>;
    /**
     * 订阅「回合以纯文本收尾」的提醒。
     *
     * 读法是 {@link PlanModeController.selectedActive}：它含未决选择，所以
     * `exit_plan_mode` 刚排进 `{ active: false }`、日志还没落的那一刻不会误提醒。
     * 宿主里同时装着 `installPlanModeCacheGuard` 时，进程级登记册保证一条
     * `llm/stream` 只被一条监听器接手，两处不会各提醒一次。
     */
    private subscribeExitReminder;
    /**
     * 注册 plan 投影，并在版本冲突时按冲突方的 stateVersion 重试一次。
     *
     * 冲突本身是「同一个宿主里另一个 preset 已经注册了 plan」：那不是错误，而是
     * 共享同一个折叠单元的前提。所以只读错误里的版本号，不按 harness 版本猜。
     * @returns 投影读面；这一代没有投影注册面时 undefined。
     */
    private acquirePlanProjection;
    /**
     * 服务是否已在自己脚下被卸载。
     *
     * 登记册（{@link registeredPlanControllerActive}）用它把「已经不算数的控制器」
     * 摘出判定：卸载之后残留的登记不能让宿主继续按老状态提醒。
     * @returns true 表示已卸载。
     */
    isDisposed(): boolean;
    /**
     * 把会话对象绑进进程级登记册，让**宿主根作用域**也能读到本控制器的判定。
     *
     * 挂载点不止一个（`installPlanModeCacheGuard` 在根作用域、本控制器可能在
     * `isolate: { planMode: true }` 的子 realm），而 `ctx.get()` 看不见子 realm。
     * 控制器每观察到一个会话就登记一次，登记册跨 realm 共享，于是两边读到同一份
     * 判定。已卸载就不再登记。
     * @param session - 会话对象。
     */
    private bindSession;
    /**
     * 已记录的计划状态。
     * @param session - 会话。
     * @returns 状态；读不到时是空状态（绝不抛错 —— 一个读失败不该打断整步）。
     */
    private planState;
    /**
     * 已记录的计划模式开关。
     * @param session - 会话。
     * @returns 是否在计划模式。
     */
    loggedActive(session: unknown): boolean;
    /**
     * 本步会呈现给模型的状态：未决选择优先，否则是已记录状态。
     * @param session - 会话。
     * @returns 是否生效。
     */
    selectedActive(session: unknown): boolean;
    /**
     * 上一次告诉模型的模式；还没发过请求时 undefined。
     * @param session - 会话。
     * @returns true / false / undefined。
     */
    loggedActiveAtLastHeader(session: unknown): boolean | undefined;
    /**
     * 会话是否处在打开的回合里（决定「立刻落日志」还是「等下一个被接受的 pre-step」）。
     *
     * 三级降级，与官方等价：agents.turnBoundaryOf（新代）> 投影里的 turnBoundary
     * 状态（旧代）> 判定为没有打开回合（无从判定时按回合结束处理，与官方的
     * 「回合之外立刻提交」一致）。
     * @param session - 会话。
     * @returns 是否有打开回合。
     */
    hasOpenTurn(session: unknown): boolean;
    /**
     * 读当前计划模式（已记录 + 未决选择），供调用方展示。
     * @param agent - 要读的 agent。
     * @returns 已记录状态，以及在果有未决选择时的目标。
     */
    get(agent: AgentLike): {
        active: boolean;
        pending?: boolean;
    };
    /**
     * 选择计划模式是否生效。
     *
     * 回合之外立刻落日志并补一句说明；回合之内留作未决选择，等下一个被接受的
     * pre-step（那时才写日志、才补说明）。重复选择当前值或已未决的同值是 no-op。
     * @param agent - 要切换的 agent。
     * @param active - 目标状态。
     * @param options - 可选：narrate=false 表示调用方的工具结果已经把话说完了。
     * @returns 发生了什么。
     */
    set(agent: AgentLike, active: boolean, options?: PlanSetOptions): PlanTransition;
    /**
     * 把一个未决选择落进日志。
     * @param session - 会话。
     */
    private onBoundary;
    /**
     * 追加一条 plan/mode 事件，并同步内存兜底状态。
     *
     * 只在 append 成功后更新内存：写失败要留下可重试的选择，而不是一个假状态。
     * @param session - 会话。
     * @param active - 目标状态。
     */
    private appendMode;
    /**
     * 把一条尾部消息塞进当前会话。
     * @param agent - 调用方 agent。
     * @param message - 用户角色消息。
     */
    private injectMessage;
    /**
     * 造一条「用户切换了模式」的尾部通知。
     *
     * 与官方的差别只有一处：进入时的通知**携带部署指引**（section）。官方把指引放在
     * 动态 system 段里，那正是前缀重建的来源；改成一次性尾部消息后，指引只付一次
     * 输入费，而且之后每一步都还在历史里（末尾追加不破坏前缀）。
     *
     * 触发条件也放宽了一点：官方只在「上一次请求头告诉过模型另一种模式」时才讲；
     * 这里在进入方向还接受 told === undefined（用户在第一发请求之前就 /plan）。
     * @param session - 会话。
     * @param target - 目标状态。
     * @returns 通知消息；不需要讲时 undefined。
     */
    narration(session: unknown, target: boolean): unknown;
    /**
     * 订阅 agent/pre-step：先 await next()，只对已经落定的决策动手。
     *
     * 三件事：把未决选择落进日志；在需要时把通知**追加到消息末尾**（末尾追加不改变
     * 已发前缀，这是这个 fork 的全部意义所在）。
     */
    private subscribePreStep;
    /**
     * 注册 exit_plan_mode —— **不带 { when }**。
     *
     * 这是与官方唯一的工具面差别，也是 tools / tools:sdk 两边零重建的全部原因：
     * 条件准入会让工具表在进入那一步变大，PTC 的 run_code 绑定与 native 声明同时重发。
     * 无条件注册后，「只在计划模式可用」由 execute 里的 loggedActive 判定执行，报错
     * 文案与官方一致。
     */
    private registerExitTool;
    /**
     * 造 exit_plan_mode 的定义。
     * @returns 工具定义。
     */
    private exitDefinition;
    /**
     * 注册 /plan 命令（手动进入/离开计划模式的入口）。
     *
     * 命令面板在部分宿主里不存在，所以这里用运行时注入：有 commands 才注册，
     * 没有就安静跳过 —— 缺一个可选服务不该让计划模式整体挂不上。
     */
    private registerPlanCommand;
}
/**
 * 计划模式下「只用纯文本收尾」时投给模型的提醒正文。
 *
 * 冻结契约的一部分：只经 {@link createPlanNotice} 的尾部用户消息投递，**不进 system
 * 段、不动工具表**，所以它不会让任何前端前缀缓存重建。
 */
export declare const PLAN_EXIT_REMINDER_TEXT: string;
/** 一条「纯文本收尾」之后的提醒状态，按会话分桶。 */
interface ExitReminderState {
    /** 连续「纯文本收尾」的次数；工具调用、离开计划模式都会清零。 */
    consecutive: number;
    /** 本回合已经排进 whenIdle 队列的提醒（同一回合只排一次）。 */
    pending: boolean;
}
/**
 * 提醒的进程级登记册。
 *
 * 两个挂载点（`PlanModeController` 与 `installPlanModeCacheGuard`）可能同时活在一个
 * 进程里，`llm/stream` 又是**全局瀑布**：同一个 `request` 对象会被一路传下去，每个
 * 监听器都能看到它。这里用登记册把两件事统一起来：
 *
 * - `claimed`：一个 `request` 只允许一条监听器接手，另一条原样 `next()` 透传；
 * - `states`：按会话分桶的计数，两处读的是同一份，cap 才是真的 1（而不是各 1）。
 */
export interface PlanModeExitReminderRegistry {
    /** 已被某条提醒监听器接手过的 `llm/stream` 请求对象。 */
    claimed: WeakSet<object>;
    /** 按会话（`agent.session ?? agent`）分桶的提醒状态。 */
    states: WeakMap<object, ExitReminderState>;
    /**
     * 按会话对象登记的 {@link PlanModeController}。
     *
     * 宿主守卫装在**根作用域**，控制器却可能挂在 dispatch preset 的
     * `isolate: { planMode: true }` 子 realm 里：那种情况下根作用域的
     * `ctx.get('planMode')` 恒为 undefined，读不到 `selectedActive`（含未决选择），
     * 提醒要么完全不来（内存兜底宿主没有 plan 投影），要么按投影读到过期的
     * `active: true` 而误提醒。控制器每见到一个会话对象就在这里登记一次，宿主
     * 守卫改成先读这里，隔离与否都读得到同一份判定。
     */
    controllers: WeakMap<object, RegisteredPlanController>;
}
/** 登记册里记录的控制器读面（结构化，避免与 cordis 实例形状耦合）。 */
export interface RegisteredPlanController {
    /** 本步会呈现给模型的状态：未决选择优先，否则是已记录状态。 */
    selectedActive(session: unknown): boolean;
    /** 控制器是否已经卸载；卸载后它的判定不再作数。 */
    isDisposed(): boolean;
}
/**
 * 用会话对象问本包的 {@link PlanModeController}：此刻算不算在计划模式。
 *
 * 与 `ctx.get('planMode')` 的区别是**看不见 realm 边界**：登记册挂在
 * `globalThis` 上，控制器往里面登记的是「这个会话由我负责」，所以宿主根作用域
 * 也能读到 preset 里 `isolate: { planMode: true }` 那个子 realm 的判定 —— 含未决
 * 选择（`exit_plan_mode` 刚排进 `{ active: false }`、日志还没落的那一刻）。
 *
 * 未登记（不是本包的控制器，比如内置 preset 挂的官方服务）、已卸载、或读法抛错
 * 时返回 undefined，由调用方自己退回投影。
 * @param session - 会话对象。
 * @returns true / false / undefined。
 */
export declare function registeredPlanControllerActive(session: unknown): boolean | undefined;
/** 提醒的安装选项。 */
export interface PlanModeExitReminderOptions {
    /**
     * 「此刻还在计划模式吗」。
     *
     * 两个挂载点各给各的读法：控制器给 `selectedActive`（含未决选择），宿主守卫给
     * plan 投影。返回 `undefined` 表示这一代读不出来 —— 那就不提醒：一条读不准的
     * 提醒会把模型从正当的收尾里拽回来，代价比漏一次大。
     * @param agent - 调用方 agent。
     * @returns true / false / undefined。
     */
    isActive?(agent: unknown): boolean | undefined;
}
/**
 * 装一台「计划模式回合结束提醒」。
 *
 * ## 它解决什么
 *
 * 计划模式里模型讲完一段话就收尾（`finish: stop`、零工具调用）时，宿主不会替它做
 * 任何事：那一回合就停在那里，直到人去催「确认呢」。这里在 `llm/stream` 上观察一
 * 次已完成、只有文本、没有工具调用的对话请求，然后在 agent 空闲之后补一条尾部通知，
 * 让模型自己选三条出路（`exit_plan_mode` / `ask_user_question` / `leave_plan_mode`）。
 *
 * ## 为什么零缓存漂移
 *
 * 一条 `agent.steer(createPlanNotice(...))` 的尾部用户消息：不注册 system 段、不动
 * `tools.definitions`、不改任何工具 schema。末尾追加不破坏已发前缀。
 *
 * ## 为什么不会重复提醒
 *
 * 同一进程里两个挂载点共享 {@link PlanModeExitReminderRegistry}：`claimed` 让一条
 * `llm/stream` 只被一条监听器接手（另一条原样透传），`states` 让两处读同一个计数。
 *
 * @param ctx - 宿主上下文（结构化：老代 ctx 也认）。
 * @param options - 见 {@link PlanModeExitReminderOptions}。
 * @returns 摘掉全部订阅的 disposer；这一代没有事件总线、或一条都没订上时 undefined。
 */
export declare function installPlanModeExitReminder(ctx: unknown, options?: PlanModeExitReminderOptions): (() => void) | undefined;
/**
 * 造一条计划模式尾部通知。
 *
 * 用 createUserMessage 而不是手写消息字面量：DSH 对每条被接纳的消息都校验 id 与
 * source，手写字面量会在第一次 steer 时同步抛错（见 SKILL 的陷阱清单）。
 * @param text - 通知正文；指引会接在它后面。
 * @param section - 计划模式指引正文，接在通知之后。
 * @returns 用户角色消息。
 */
export declare function createPlanNotice(text: string, section?: string, summary?: string): unknown;
export default PlanModeController;
//# sourceMappingURL=entry-plan-mode.d.ts.map