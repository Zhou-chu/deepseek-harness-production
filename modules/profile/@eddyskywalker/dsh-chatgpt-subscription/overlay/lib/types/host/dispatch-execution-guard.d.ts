/**
 * 「调度执行守卫」——在**执行期**拦住两类越界调用，并把主控自己提问时的畸形
 * 载荷挡在弹窗之前。
 *
 * ## 为什么需要它
 *
 * 调度模式（dispatch preset）里主控与子代理跑在同一进程、同一套工具注册面上，
 * 于是有三件事会悄悄坏掉：
 *
 * 1. **子代理越权调用主控专用工具**。`ask_user_question`、`exit_plan_mode`、
 *    `create_goal` 这些是**主控的**决定口：让子代理自己问用户、自己进/出计划模式、
 *    自己建目标，都会把「一个决定」拆成两个决定——子代理问完，用户答了，主控却
 *    不知道问过什么。子代理本来就该把未决问题**带回**主控，而不是自己去问。
 * 2. **等待子代理期间空等**。子代理还在跑的时候，主控用 `sleep` 空转，既烧 token
 *    又错过通知到达的那一刻。正确做法是**结束这一轮**，让内置的子代理完成通知把
 *    它叫醒（R-W）。
 * 3. **主控自己的提问载荷畸形**。模型会把一次「给候选方案」写成同一道题问三遍、
 *    把选项整段 JSON 糊进键名（`"options [{"`）、把 `id` 写成 `":"` 或空串——
 *    用户在弹窗里点完，回答却对不回任何问题。这种载荷必须在**弹窗之前**就退回给
 *    模型，让它下一轮自己改对（见 {@link validateAskUserQuestionArgs}）。
 *
 * ## 零 Kimi Code 缓存漂移
 *
 * 守卫**只**用 `ctx.tools.guard(exec => …)` 这一条执行期接缝：
 *
 * - 不包 `tools.definitions`，不包 `tools.register`，不听
 *   `system-prompt/assemble`——工具声明面（`tools:sdk` 段与顶层工具 schema）
 *   保持逐字节恒定，Kimi Code 的前缀缓存不会因为这个守卫重建一次。
 * - 拦截发生在**调用执行时**，模型看到的工具表完全没变，所以「看得见」与
 *   「叫得动」仍然被拆开：工具照常出现在表里，只是越界的调用被拒。
 *
 * ## 判定从哪来
 *
 * 两条判定都走**结构探测**，不 import 任何 harness 代次专属的类型：
 *
 * - 「你是不是子代理」：先看**持久会话血缘**（`session.header.origin ===
 *   'subagent'`），再看宿主活着的**存活根**（`agents.roots()`）。两条都是
 *   读得着的既有事实，不新增任何状态。
 * - 「你还有没有在跑的子代理」：依次问 `subagents.list` 与 `agents.list`，
 *   看有没有 `status === 'running'` 的直接子代。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/host/dispatch-execution-guard
 */
/**
 * 子代理**不得**直接调用的主控专用工具。
 *
 * 这七个都是「决定口」或「交付口」，不是「干活口」：
 *
 * - `ask_user_question` / `exit_plan_mode` / `enter_plan_mode` /
 *   `leave_plan_mode`：计划与提问的决定权在主控；
 * - `create_goal` / `update_goal`：目标由主控持有；
 * - `present`：交付口由主控掌握。
 *
 * 子代理遇到需要决定的地方，正确动作是**把问题带回主控**，让主控去调这些工具。
 */
export declare const DEFAULT_DELEGATED_BLOCKED_TOOLS: readonly ["ask_user_question", "exit_plan_mode", "enter_plan_mode", "leave_plan_mode", "create_goal", "update_goal", "present"];
/**
 * 承载「等待」语义的 shell 工具。
 *
 * 这三个是本包与宿主都会用到的 shell 入口：它们的 `command` 参数里可能藏着
 * `sleep`。空等只在**确实有在跑的子代理**时才是问题（有子代理时应当结束这一
 * 轮等通知），没有子代理时 `sleep 1` 只是普通命令，不该拦。
 */
export declare const DEFAULT_SHELL_TOOLS: readonly ["bash", "pwsh", "win_bash"];
/** 守卫选项。 */
export interface DispatchExecutionGuardOptions {
    /**
     * 当前是否启用拦截。**每次执行都重读**，所以设置保存后下一步就生效，
     * 不需要重挂任何一行。
     */
    readonly enabled?: () => boolean;
    /**
     * 「这个调用方还有没有在跑的子代理」的**直接注入口**。
     *
     * 宿主探测（`subagents.list` / `agents.list`）在测试里不好复现，而这条
     * 判定决定了一条 sleep 命令会不会被拒——它必须能被单独测。给了这个回调就以
     * 它为准，不再走宿主探测。
     */
    readonly hasRunningChildren?: (agent: unknown) => boolean;
}
/**
 * 这个调用方是不是**子代理**。
 *
 * 判定分两级，先看能独立成立的持久事实，再看宿主当前活着的存活根：
 *
 * 1. **持久会话血缘**：`session.header.origin === 'subagent'`。这是子代理会话
 *    创建时就写下的血缘，跨宿主代次都在，不依赖任何服务是否挂载。
 * 2. **存活根判定**：宿主提供 `agents.roots()` 时，一个**不在**存活根集合里的
 *    agent 就是别人的孩子。先核对**存活**（`agents.get(id) === agent`）：不是
 *    那个 id 当前登记的存活 agent，说明这个调用方已经过期或已被顶替——判它是不是
 *    子代理没有意义，放行。
 *
 * 宿主没有 `agents` 服务（或老代没有 `roots`）时，判不了就**放行**：把一个
 * 读不出来的身份当成子代理去拦，会拦掉主控自己的正常调用。
 *
 * @param agent - 调用方 agent。
 * @param ctx - 宿主上下文（可选；用于读 `agents` 服务）。
 * @returns 是子代理时为 true。
 */
export declare function isDelegatedCaller(agent: unknown, ctx?: unknown): boolean;
/**
 * 判断一条命令是不是**纯等待**。
 *
 * 判据：整条命令**按分隔符切开后**，至少有一条是 sleep/wait，而**每一条**都是
 * sleep/wait 或者无害的空转（回显、真、冒号、注释）。只要有一条在做真事
 * （`sleep 1 && npm test`、`git status`、`node …`），整条命令就不是纯等待——
 * 这类命令**必须放行**，否则守卫会拦掉正当的后台工作。
 *
 * @param command - 候选命令。
 * @returns 是纯等待时为 true。
 */
export declare function isPureSleepCommand(command: unknown): boolean;
/**
 * 这个调用方当前**还有没有在跑的子代理**。
 *
 * 两条宿主探测，任何一条给出答案就算数：
 *
 * 1. `subagents.list(agent, 'children')`（老代退化成 `subagents.list(agent)`）：
 *    直接子代里有没有 `status === 'running'` 的。
 * 2. `agents.list()`：活着且 `status === 'running'`、并且 `parent` 就是这个
 *    调用方的那些 agent。
 *
 * 宿主提供 `hasRunningChildren` 回调时以它为准（直接注入口，见
 * {@link DispatchExecutionGuardOptions.hasRunningChildren}）。
 *
 * @param agent - 调用方 agent。
 * @param ctx - 宿主上下文（可选；用于读 `subagents` / `agents` 服务）。
 * @returns 有在跑的子代理时为 true。
 */
export declare function hasRunningChildSubagent(agent: unknown, ctx?: unknown): boolean;
/**
 * 解析「调度执行守卫」当前是否启用。
 *
 * 沿 volatile 活引用取当前值，所以设置保存后立刻生效。缺省、非法值、读取抛错都
 * 按**开启**处理：守卫是保护，不是功能开关，读失败不该把保护关掉。
 *
 * @param config - 插件配置（活引用或普通值）。
 * @returns 是否启用。
 */
export declare function resolveDispatchExecutionGuardEnabled(config?: {
    dispatchExecutionGuard?: {
        get(): boolean | undefined;
    } | boolean;
}): boolean;
/**
 * 校验主控 `ask_user_question` 的调用载荷。
 *
 * 这是**执行期**的结构校验：工具声明面一个字节不动（前缀缓存零漂移），但畸形
 * 的载荷在真正弹给用户之前就被挡回给模型，让模型下一步就能自己改对。
 *
 * 三类畸形各自能被模型自助修好：
 *
 * 1. **选项嵌套被摊平**——`"options [{"`、`"options："` 这类键名，或者把
 *    `label` / `description` 摊在问题对象上。指引它写成
 *    `{"id": …, "question": …, "options": [{"label": …, "description": …}]}`。
 * 2. **`id` / `question` 退化**——空串、`":"`、`"---"`、纯空白，或者在同一个
 *    批次里重复。重复的问题文本要并成**一道题多个选项**，而不是问两遍。
 * 3. **选项内部坏掉**——不是对象、缺 `label`、同一题里 `label` 重复。
 *
 * **开放题必须继续放行**：`options` 缺省就是一道开放题，`options: []`（适配层
 * 的空数组兜底）同样放行；只有数组里真有条目时才逐条校验。
 *
 * 非对象载荷、缺 `questions`、`questions` 不是数组或为空时一律返回 undefined：
 * 那几种形态归底层工具自己的 schema 与空检查管，守卫不重复判、也不抢它的文案。
 *
 * @param args - 已解析的工具参数。
 * @returns 合法时为 undefined；畸形时是 `INVALID_USER_QUESTION: …` 文案。
 */
export declare function validateAskUserQuestionArgs(args: unknown): string | undefined;
/**
 * 装一台「调度执行守卫」。
 *
 * 只用 `ctx.tools.guard()` 这一条执行期接缝：工具声明面（`tools:sdk` 段与顶层
 * 工具 schema）一个字节都不改，Kimi Code 的前缀缓存不会因为这个守卫重建。
 *
 * @param ctx - 宿主上下文。
 * @param options - 守卫选项。
 * @returns 注销守卫的函数；宿主没有 `guard` 接缝时是一个空操作。
 */
export declare function installDispatchExecutionGuard(ctx: unknown, options?: DispatchExecutionGuardOptions): () => void;
//# sourceMappingURL=dispatch-execution-guard.d.ts.map