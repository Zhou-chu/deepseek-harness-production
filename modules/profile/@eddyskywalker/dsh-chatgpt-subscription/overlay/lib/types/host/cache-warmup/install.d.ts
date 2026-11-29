/**
 * 「缓存预热」宿主集成的挂载点。
 *
 * 这个文件把核心（结果投影、预算、引用存储、指标）接到宿主上，挂四样东西：
 *
 * 1. `tools/post-execute` 上的**新结果投影**：受控线路的程序传输结果（PTC 的
 *    `run_code` 与 Code Mode 的 `code_run`）交给
 *    `projectToolResult`，能可靠结构化提取的大结果被换成带 `ref://` 引用的预览；
 * 2. `cache_warmup_result` 工具（`result-tool.ts`），预览的唯一精确补读入口；
 * 3. 一段**静态**系统提示词引导（见 `CACHE_WARMUP_GUIDANCE`）；
 * 4. 结构化指标日志（`logging.ts`）。
 *
 * ## 只处理新结果
 *
 * post-execute 是每条工具结果各触发一次的**当下**事件：这里改的只是这次调用即将
 * 写进历史的 content。历史里已经落下的结果不会被回改，`promptCacheKey`、replay、
 * mapper、动态工具 in-history 机制一概不碰——它们读的是同一个 content，改历史
 * 等于让同一个会话两次重放得到两段不同的字节。
 *
 * 因此开关的语义是**只影响之后的新结果**：关掉之后，已有的 preview/refId 继续
 * 存在、继续可读（引用过期与否归存储管），只是不再产生新的。
 *
 * ## 可选服务一律走 `ctx.get()`
 *
 * `tools` 与 `systemPrompt` 都不在本插件的 `inject` 里（前者由宿主另装，后者
 * 出现与否随 harness 代次）。Cordis 对没写进 `inject` 的服务直接读属性会抛
 * `cannot get property "..." without inject`，一次就够把整个插件打成 degraded。
 * 所以这里全部是**调用时**的 `get()`，缺席就安静降级：没有 tools 就不注册工具，
 * 没有 systemPrompt 就不挂引导，插件照样挂得上。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/install
 */
import { type CacheWarmupDurableHint, type ResultReferenceStore } from './index.ts';
import { type CacheWarmupLogger } from './logging.ts';
import type { CacheWarmupSettings } from './settings.ts';
/**
 * 本模块服务的线路。
 *
 * Kimi 是缺少显式 provider 列表时的兼容回退；宿主正常接线会注入受控线路表。
 * 是否投影由当前设置决定，是否补读已有 ref 则由会话所有权与受支持路由决定。
 */
export declare const CACHE_WARMUP_PROVIDER = "kimi-code";
/**
 * 默认被投影的主工具名（保留导出供向后兼容）。
 *
 * 它只是 PTC 家族的**第一个**名字，完整集合见
 * {@link CACHE_WARMUP_PTC_TRANSPORT_TOOLS}：判断「这条结果来自程序传输」一律用
 * `isPtcTransportName()`，不要再写第二个字面量比较。
 */
export declare const CACHE_WARMUP_SOURCE_TOOL = "run_code";
/**
 * 允许进入结果投影的工具集合。
 *
 * 除了 PTC 家族的程序传输（`run_code` 与 Code Mode 的 `code_run`），宿主的独立
 * Shell 与后台任务输出工具（`win_bash`、`bash`、`pwsh`、`job_output`）同样经常
 * 吐出整屏测试/构建日志。源码读取/编辑类工具（`read`、`edit`、`grep`、`glob`、
 * CodeGraph 等）不在此列，保持 100% 原样。
 */
export declare const CACHE_WARMUP_SOURCE_TOOLS: ReadonlySet<string>;
/** 提示词分节名，全局唯一（重复注册会抛错）。 */
export declare const CACHE_WARMUP_SECTION_NAME = "plugin:cache-warmup";
/**
 * 引导词在提示词里的排序位。
 *
 * 插件族占用的区间在部署人设之后、SDK 的 `PLAN_POLICY`(500) 之前；进展更新占了
 * 220，这里取 225，紧挨着它但不并列。
 */
export declare const CACHE_WARMUP_SECTION_ORDER = 225;
/**
 * 一段**恒定**的引导词：告诉模型预览是什么、怎么补读。
 *
 * 文本与开关无关，这是刻意的——系统提示是缓存前缀的第一段，会话中途改一个字就
 * 让整段前缀失效、整段重新计费。开关的语义只交给 post-execute 与工具。
 */
export declare const CACHE_WARMUP_GUIDANCE: string;
/**
 * 静态引导词的文本提供者。
 * @returns 一个永远返回同一段文本的函数（系统提示的稳定前缀）。
 */
export declare function cacheWarmupSectionText(): () => string;
/** 一次工具调用所属的线路。 */
export interface CacheWarmupRoute {
    /** 当前会话被路由到的 provider id。 */
    readonly provider?: string;
    /** 当前会话标识；引用归属、预算与命中率都按它记账。 */
    readonly sessionId?: string;
}
/**
 * 读一次工具调用所属的线路。
 *
 * provider 先问会话的 request header（那是本轮请求真正走的那条线），再退回
 * agent 自己的 options。两处都没有就返回空对象——调用方据此放手，而不是猜一个。
 * @param agent - 事件里的调用方 agent。
 * @returns 线路信息；读不到的字段省略。
 */
export declare function cacheWarmupRouteOf(agent: unknown): CacheWarmupRoute;
/** 挂载选项。 */
export interface CacheWarmupOptions {
    /**
     * 读取当前设置。
     *
     * 必须是**函数**：loader 把 volatile 字段换成活引用，设置保存时就地写新值而不
     * 重挂插件行；apply 时求值一次存下来的写法会让开关在会话中途失效。
     */
    settings: () => CacheWarmupSettings;
    /**
     * 结果引用存储。
     *
     * 缺省时按需构造一个 `FileResultReferenceStore()`（核心的 `CACHE_WARMUP_DEFAULTS`
     * 提供其余默认值）；注入一个工厂是为了让测试与别的部署换掉存储，而不必改这里。
     */
    store?: () => ResultReferenceStore | undefined;
    /**
     * 进程重启后尚无内存报告时的持久化预热状态回退读取器（可选）。
     */
    durableHint?: (sessionId: string, provider?: string) => CacheWarmupDurableHint | undefined;
}
/** 本模块读得到的宿主上下文（Cordis Context 结构上满足；测试可用假对象）。 */
export interface CacheWarmupContext {
    /** Cordis 的副作用登记：回调返回的 disposer 会随插件卸载执行。 */
    effect?<T>(execute: () => T, label?: string): unknown;
    /** Cordis 的事件总线。 */
    on?(event: string, listener: (...args: never[]) => unknown): () => void;
    /** 服务查找：**调用时**读可选服务，不触发 inject 断言。 */
    get?(name: string): unknown;
    /** 宿主 logger（可选）。 */
    logger?: CacheWarmupLogger;
}
/**
 * 挂载「缓存预热」的宿主半边。
 * @param ctx - 宿主插件上下文。
 * @param options - 挂载选项（设置读取器、可选的存储工厂）。
 * @returns 卸载函数；重复挂载时返回一个空操作。
 */
export declare function installCacheWarmup(ctx: CacheWarmupContext, options: CacheWarmupOptions): () => void;
/**
 * 本文件刻意**不保留**任何"把异常压成一句话"的辅助函数。
 *
 * 这里曾经有一个 `describe(error)`，把 `error.message` 截断后拼进宿主日志。它看上去
 * 无害（只取第一行、还截了长度），实际上是一条原文出口：异常消息里常常带着绝对
 * 路径、命令行片段、凭据，或者被读取结果的一段正文。三处降级日志现在统一走
 * {@link cacheWarmupErrorLabel}——只输出稳定的 name/code。
 */
//# sourceMappingURL=install.d.ts.map