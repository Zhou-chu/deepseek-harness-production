/**
 * 「PTC SDK 段前缀缓存守卫」——把 `tools:sdk` 段按会话冻结下来。
 *
 * ## 为什么需要它
 *
 * PTC 模式下模型看到的不是逐个工具 schema，而是 system prompt 里的一段
 * `tools:sdk`（TypeScript / Python 的 SDK 声明）。这段正文由工具注册表在
 * **装配那一刻**现算：`tools.definitions(scope, toolSet)`。
 *
 * 带 `when` 条件的工具（按步骤准入）会让 `toolSet` 逐步变化：这一步准入了
 * `exit_plan_mode`，下一步又没准入，于是 `tools:sdk` 段逐步重写。system prompt
 * 一旦被改写，前缀缓存从改写处起全部作废——在 Kimi Code、MiniMax Code 这种按
 * 前缀缓存计费的线路上，一次抖动就是几万 token 的全价重建。
 *
 * ## 做什么、不做什么
 *
 * 1. 包住 `tools.definitions(scope, toolSet)`：受保护 provider 下忽略步骤级
 *    `toolSet`，一律取未过滤的 `definitions(scope, undefined)`。
 * 2. **不碰** `tools.executable(name, scope, toolSet)`：执行期的步骤准入闸门
 *    原样保留，`when` 为假时调用该工具照样失败（`UNKNOWN_TOOL`）。工具「看得见」
 *    与「叫得动」被刻意拆开：看得见是为了缓存稳定，叫得动仍由步骤准入说话。
 * 3. 监听 `system-prompt/assemble` 瀑布，把首个非空 `tools:sdk` 正文按会话缓存；
 *    只要未过滤工具集的名字与数量没变（工具注册/注销是唯一的合法变更来源），
 *    后续每一步都复用同一份字节。
 *
 * ## 跨代兼容
 *
 * `definitions(scope, toolSet)` 只在较新的工具层里存在。没有它的那一代
 * （`schemas(scope)` 形态）本守卫什么也不包：那一代的工具表本来就是逐步稳定的，
 * 缓存不会抖动，守卫无事可做。因此这里全程结构探测，不 import 任何工具层类型。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/host/ptc-sdk-cache-guard
 */
/** 受保护的 provider：Kimi Code 线路。 */
export declare const KIMI_CODE_PROVIDER = "kimi-code";
/** 受保护的 provider：MiniMax Code 线路。 */
export declare const MINIMAX_CODE_PROVIDER = "minimax-code";
/**
 * 默认受保护的 provider 名单。
 *
 * `kimi-code` 与 `minimax-code` 都按前缀缓存计费：`tools:sdk` 段一旦被改写，
 * 前缀缓存从改写处起全部作废，所以这两条线路默认都要冻结 SDK 段。
 */
export declare const DEFAULT_PTC_SDK_CACHE_PROVIDERS: readonly string[];
/** PTC 生成的 SDK 段名。 */
export declare const PTC_SDK_SECTION_NAME = "tools:sdk";
/** 守卫选项。 */
export interface PtcSdkCacheGuardOptions {
    /**
     * 命中即冻结 `tools:sdk` 的 provider 名单。
     *
     * 省略时用 `['kimi-code', 'minimax-code']`。
     */
    providers?: readonly string[];
}
/** 守卫句柄。 */
export interface PtcSdkCacheGuard {
    /** 还原被包装的 `tools.definitions` 并移除事件监听；可重复调用。 */
    dispose(): void;
    /**
     * 立刻尝试包装一个工具注册表实例。
     *
     * @param tools - 候选实例（结构探测，不看类身份）。
     * @returns 本次是否真的包上了（已包过、不是工具层、没有 `definitions` 都为 `false`）。
     */
    wrapToolsService(tools: unknown): boolean;
}
/**
 * 读一个装配 scope 的 provider。
 *
 * 四处来源按可靠性排序：
 *
 * 1. **请求头快照** —— 唯一反映「已经真的路由到哪个 provider」的那一份；
 * 2. **agent 的模型选择面** `scope.model.current()` —— 宿主自己的读面：先给
 *    **已记录的**选择（pending ?? lastUsed），没有记录时才退回 agent 选项
 *    （harness：packages/core/agent/src/model-selection.ts 的 `AgentModel.current`）。
 *    首步还没有请求头时，这是唯一还能说出「这一场走哪条线路」的地方；
 * 3. **agent 选项** —— 还没发出请求时唯一的意图；
 * 4. **scope 上的裸 provider 字段** —— 最后的兜底。
 *
 * 每一处读取都独立 try/catch：任何一处抛错都只是「这一处读不到」，不改变其余
 * 来源的行为，也不让整次读取失败。
 *
 * @param scope - 装配 scope（通常是 agent）。
 * @returns provider id；读不到时为 `undefined`。
 */
export declare function readScopeProvider(scope: unknown): string | undefined;
/**
 * 装一台「PTC SDK 段缓存守卫」。
 *
 * 幂等性由 `WeakSet` 保证：同一个工具注册表实例只包一次。
 *
 * @param ctx - 宿主上下文（结构探测；传入非对象时只返回一个空守卫）。
 * @param options - 守卫选项。
 * @returns 可销毁的句柄。
 */
export declare function installPtcSdkCacheGuard(ctx: unknown, options?: PtcSdkCacheGuardOptions): PtcSdkCacheGuard;
export default installPtcSdkCacheGuard;
//# sourceMappingURL=ptc-sdk-cache-guard.d.ts.map