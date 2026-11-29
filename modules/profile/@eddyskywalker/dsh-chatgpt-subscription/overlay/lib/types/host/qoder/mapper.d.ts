/**
 * Qoder（订阅）线路对话端的 wire mapping。
 *
 * 这条线路的协议面**不是** OpenAI：它把一份 OpenAI 形状的对话包进 Qoder 自己的
 * \`RemoteChatAsk\` 信封，过一道自定义 body codec，再用 COSY 头签名（cosy.ts）。
 * 本文件只管「对话形状 ⇄ 信封里的 \`messages\`/\`parameters\`」与「信封 SSE ⇄ DSH chunks」；
 * 签名与编码在 cosy.ts，传输在 adapter.ts——三层各管一层，是因为每层都有独立的
 * fixture/测试锁定它（cosy 层有 frozen fixtures，本层有 mapper 测试）。
 *
 * 逐字来源（docs/qoder-line-plan.md §3.5/§3.6）：
 *
 * - 请求信封字段集：qodercli2api \`infer-user-no-org.json\` 的 \`body_raw\`（frozen fixture）；
 * - \`parameters\` 里的思考控制：pi-provider \`stream.ts\`（\`enable_thinking\` 布尔 +
 *   \`reasoning_effort\` 档位，仅当目录的 \`thinking_config.enabled.efforts\` 存在才发档位）；
 * - 响应信封：\`data:{headers, body, statusCodeValue}\`，\`body\` 再解析出 OpenAI chunk；
 *   \`[DONE]\` 两种形态（裸帧与信封 \`body:"[DONE]"\`）都结束读取；\`event:finish\` 是
 *   权威终止事件（qodercli2api §7）；
 * - usage 口径：\`prompt_tokens\` **含** \`cached_tokens\`，DSH 互斥计数所以减回去
 *   （pi-provider \`stream.ts\` 同一减法）。
 *
 * 与 step-code mapper 同源的辅助（消息投影、图片预算、tool_call 聚合）按同一套写，
 * 因为上游信封里装的确实是 OpenAI 形状的消息数组。
 *
 * @module dsh-chatgpt-subscription/qoder-mapper
 */
import type { QoderModelEntry } from './model-catalog.ts';
import { LlmError, type GenerateOptions, type OutboundContentBlock, type StreamChunk, type TokenUsage } from '../common/llm-compat.ts';
import { resolveRequestImages, type AttachmentImageReader, type ResolvedRequestImage, type ResolvedRequestImages } from '../common/request-images.ts';
export { resolveRequestImages };
export type { AttachmentImageReader, ResolvedRequestImage, ResolvedRequestImages };
/**
 * 一次请求允许携带的 Base64 图片总量。
 *
 * Qoder 没有公开的逐请求图片上限，所以这是防御性预算而不是文档化限制：
 * 与 step-code 取同一个 12 MB，让失控的对话降级成占位文本而不是拖垮传输。
 */
export declare const QODER_MAX_REQUEST_IMAGE_BYTES: number;
/** 共享图片预算，供想要插件保守上限的调用方使用。 */
export declare const QODER_SHARED_IMAGE_BUDGET = 1500000;
/**
 * \`request_id\` 重复时上游报的业务错误码（逐字 qodercli2api §5：
 * 服务端对重复值返回 code 103）。它**不是**可安全自动重试的状态——
 * 重试必须用新的 request_id，而不是重发同一份。
 */
export declare const QODER_ERROR_DUPLICATE_REQUEST_ID = "103";
/** token 失效的业务错误码（CN 报「Login expired」，pi-provider oauth.ts 注释）。 */
export declare const QODER_ERROR_LOGIN_EXPIRED = "105";
/**
 * 响应侧「缓存读入量」的解析优先级，从先到后。
 *
 * 1. \`prompt_tokens_details.cached_tokens\` —— OpenAI 规范的字段（pi-provider 的主读法）；
 * 2. **顶层 \`cached_tokens\`** —— Qoder 网关可能直接平铺（step-code 线路的教训：
 *    官方文档只展示顶层字段时，它必须在自己那条分支上被认）；
 * 3. \`prompt_cache_hit_tokens\` —— DeepSeek 一族网关的命名（Qoder 的部分模型上游是它）；
 * 4. 0。
 *
 * 都不命中时取 0：0 表示「上游没报」，而不是「一定没命中」。
 */
export declare const QODER_CACHE_READ_FIELD_ORDER: readonly ["prompt_tokens_details.cached_tokens", "cached_tokens", "prompt_cache_hit_tokens"];
/**
 * 一次请求超过 {@link QODER_MAX_REQUEST_IMAGE_BYTES} 时，把最旧的内联图片换成
 * 可见占位文本。持久历史不动，只有即将发出的这份请求变（与兄弟线路同一机制）。
 */
export declare function offloadOldestQoderRequestImages(options: GenerateOptions, images?: ResolvedRequestImages): GenerateOptions;
/** 信封里的消息形状（OpenAI Chat Completions 词汇）。 */
type QoderWireMessage = Record<string, unknown>;
/**
 * 收窄一个 tool_call id 到 Qoder 接受的形状（\`^[a-zA-Z0-9_-]{1,64}$\`，
 * 逐字 pi-provider transform.ts 的注释）。线上重写，映射不回内部——
 * DSH 自己的 id 本来就在这个形状里，这只是对上游边界的防守。
 */
export declare function qoderWireToolCallId(id: string): string;
/** 线上请求需要的、而对话本身不携带的旋钮。 */
export interface QoderWireRequestOptions {
    /** 所选模型是否声明图片输入（\`is_vl\`）。 */
    supportsImages?: boolean;
    /** 调用方没给输出上限时用的上限；通常取目录行的 \`defaultMaxTokens\`。 */
    defaultMaxTokens?: number;
    /** 该模型是否推理模型（不是推理模型就一个思考字段都不发）。 */
    reasoning?: boolean;
    /** 该模型声明的真实档位梯子；空 = 没有 effort 字段（toggle 形态或不推理）。 */
    reasoningEfforts?: readonly string[];
    /** 思考能否关闭（目录 \`thinking_config.disabled\`）。 */
    thinkingDisableable?: boolean;
}
/** 出厂默认：不认图、不发思考字段、没有梯子。 */
export declare const DEFAULT_QODER_WIRE_REQUEST_OPTIONS: QoderWireRequestOptions;
/**
 * 一行目录的线上旋钮（字段逐列复制只住在这一处；adapter 只加它自己的覆盖）。
 */
export declare function qoderRequestOptionsFor(entry: QoderModelEntry | undefined, overrides?: {
    defaultMaxTokens?: number;
}): QoderWireRequestOptions;
/**
 * 发到线上的思考控制（\`parameters\` 里的两个字段），或两个都不发。
 *
 * 逐字 pi-provider \`stream.ts\` 的语义（来源 \`@qoder-ai/qodercli\`）：
 *
 * - 模型不是推理模型 → 一个字段都不发；
 * - 推理模型但调用方没选档位 → \`enable_thinking: false\`（不默认让它想——
 *   想了更慢更费额度，用户没要求）；
 * - 调用方选了档位：收敛到模型真实梯子（types.ts 的 convergeQoderEffort）；
 *   梯子是 effort 形态才发 \`reasoning_effort\`，toggle 形态只发开关；
 *   收敛到 \`none\`（或模型说思考可关而调用方要关）→ \`enable_thinking: false\`。
 */
export declare function resolveQoderThinking(requested: unknown, request: QoderWireRequestOptions): {
    enable_thinking: boolean;
    reasoning_effort?: string;
} | undefined;
/**
 * 会话与请求的稳定 id（缓存亲和）。
 *
 * 逐字 pi-provider \`stream.ts\` 的设计：\`session_id\` 的稳定段来自账号+模型的哈希，
 * 会话段来自宿主给的 sessionId（没有才现造一个）；\`request_set_id\` 是会话内容的
 * 稳定哈希（重试同一份请求时不变，服务端去重靠它配合 \`request_id\` 的分工：
 * \`request_id\` 每次请求唯一，重复报 code 103）。
 */
export declare function qoderSessionId(uid: string, modelKey: string, sessionId: string | undefined): string;
/** 会话内容的稳定哈希（\`request_set_id\` / \`chat_record_id\`）。 */
export declare function qoderChatRecordId(modelKey: string, messages: readonly QoderWireMessage[], tools: unknown, maxTokens: number): string;
/** 装配一份 RemoteChatAsk 的调用方材料。 */
export interface QoderChatRequestContext {
    /** 上行模型 key（\`X-Model-Key\` / \`model_config.key\`）。 */
    modelKey: string;
    /** 目录行（\`model_config\` 的其余字段从这里还原成上游形状）。 */
    entry: QoderModelEntry | undefined;
    /** 当前生效的 COSY 版本（\`business.version\` 填它，与官方 CLI 一致）。 */
    cosyVersion: string;
    /** DSH 会话 id（缓存亲和的稳定段之外的那一段）。 */
    sessionId?: string;
    /**
     * 当前账号的 uid（上游账号 id，\`Cosy-User\` 头用的同一个值）。
     *
     * 它进 \`session_id\` 的**稳定段**：同一段对话在同一个账号下要落在同一段会话上
     * （缓存亲和），换账号就必须换一段，否则两个账号的对话会串到同一段会话上去。
     * 缺 uid 时退回旧兜底（稳定段只由模型决定）——那是「我们只知道这么多」，
     * 不是编一个账号出来。
     */
    uid?: string | null;
}
/**
 * 拼一份 RemoteChatAsk 请求体（**未编码**的 JSON 对象）。
 *
 * 字段集与取值逐字按 frozen fixture 的 \`body_raw\`（docs/qoder-line-plan.md §3.5）；
 * 顶层 \`system\` 与领头的 \`role:system\` 消息**都填**（官方 CLI 两处都填——
 * fixture 锁定；pi-provider 实测顶层字段被服务端忽略，填两份是无害的冗余）。
 *
 * 返回对象之后，调用方（adapter）**必须**用 \`JSON.stringify\` 串行化一次、
 * 拿那一份字节去编码+签名+发送：签名覆盖的是字节，任何中间的一道
 * parse/re-marshal 都会让签名的字节与发送的字节漂移。
 */
export declare function buildQoderChatRequest(options: GenerateOptions, images: ResolvedRequestImages, request: QoderWireRequestOptions, context: QoderChatRequestContext): Record<string, unknown>;
/** 一帧 usage 读下来的归一化结果。 */
export interface QoderParsedUsage {
    /** 端点的聚合 prompt 计数（缓存拆分前）。 */
    promptTokens: number;
    /** 未命中输入，与两个缓存桶互斥。 */
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
}
/** 一帧 usage 的缓存读入量，按 {@link QODER_CACHE_READ_FIELD_ORDER} 逐条走。 */
export declare function readQoderCacheReadTokens(usage: Record<string, unknown>): number;
/**
 * 归一化一帧 \`usage\` 到 DSH 的互斥计数。
 *
 * Qoder 遵循 OpenAI 语义：\`prompt_tokens\` **含** \`cached_tokens\`，所以缓存两桶
 * 从聚合里减回去（pi-provider \`stream.ts\` 的同一减法）。\`cacheable_tokens\` 是容量
 * 指标而不是写入计数（首轮写入时它也是 0），**不**映射到 cacheWrite。
 *
 * \`usage.credits\` / \`billable\`（Qoder 的计费字段）不进 DSH 的 TokenUsage——
 * 它没有对应的格子，而订阅单价未公开，折成金额是编造（计划 §5）。
 */
export declare function parseQoderUsage(raw: unknown): QoderParsedUsage | undefined;
interface PendingToolCall {
    blockIndex: number;
    id: string;
    name: string;
    arguments: string;
    started: boolean;
}
/** 一条 Qoder 流式响应的累计状态。 */
export interface QoderStreamState {
    blocks: OutboundContentBlock[];
    current: OpenTextBlock | null;
    /** wire tool index -> 累计中的调用。 */
    toolCalls: Map<number, PendingToolCall>;
    hasContent: boolean;
    hasToolCall: boolean;
    finishReason: string | null;
    /** 终止依据到了（\`[DONE]\` 任一形态或 \`event:finish\`）。 */
    done: boolean;
    /** 终止 chunks 已经发出过。 */
    finished: boolean;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    sawUsage: boolean;
}
interface OpenTextBlock {
    index: number;
    type: 'text' | 'reasoning';
    text: string;
}
export declare function createQoderStreamState(): QoderStreamState;
/**
 * 喂一行 SSE。
 *
 * 信封形状（qodercli2api §7，pi-provider \`stream.ts\` 同一读法）：
 *
 * - \`data:{"headers":{…},"body":"<inner JSON string>","statusCodeValue":200}\`：
 *   \`body\` 再解析一次得到 OpenAI \`chat.completion.chunk\`；
 * - \`statusCodeValue != 200\` 是**错误信封**，转成 LlmError 抛出；
 * - \`[DONE]\` 两种形态都结束：裸 \`data:[DONE]\` 与信封 \`body:"[DONE]"\`；
 * - \`event:finish\` 是权威终止事件（它自己的 data 里是耗时统计，不是内容）；
 * - 心跳与其它 \`event:\` 帧不产生任何 chunk（调用方在字节层喂看门狗）。
 */
export declare function processQoderStreamLine(line: string, state: QoderStreamState): StreamChunk[];
/** 一次应答的 DSH 记账（缓存字段为 0 时省略）。 */
export declare function qoderStreamTokenUsage(state: QoderStreamState): TokenUsage;
/**
 * 冲刷所有打开的块，然后发 usage 与终止 finish。
 *
 * 顺序是硬要求：DSH 在 \`finish\` 上结算一次调用，之后到达的 usage 永远入不了账。
 */
export declare function closeQoderStream(state: QoderStreamState): StreamChunk[];
/**
 * 没有终止事件的流是被截断的回复，不是一份完整答案。
 */
export declare function assertQoderStreamComplete(state: QoderStreamState): void;
/**
 * 上游「资源不足 / 排队中」的业务码与 subCode。
 *
 * 上游把它作为 **HTTP 200 + SSE 错误信封** 送达（\`statusCodeValue: 403\`），
 * body 里带着 403 → 10605 的码链、\`subCode: RESOURCE_LIMIT\`、排队人数与
 * \`retryAfterSeconds\`。它描述的是**上游容量**，不是凭据——把它分类成 AUTH
 * 会把用户引向「重建令牌 / 重新登录」的死路，而那把令牌根本没坏。
 */
export declare const QODER_ERROR_RESOURCE_LIMIT = "10605";
/** 上游排队时的 subCode（与 {@link QODER_ERROR_RESOURCE_LIMIT} 成对出现）。 */
export declare const QODER_ERROR_SUB_RESOURCE_LIMIT = "RESOURCE_LIMIT";
/** 上游排队 subCode 的已知拼写变体（上游历史报文偶现 `REOSURCE_LIMIT`）。 */
export declare const QODER_ERROR_SUB_RESOURCE_LIMIT_TYPO = "REOSURCE_LIMIT";
/**
 * 上游「额度用尽」的业务码（另一种 403，body 里带 `pricingUrl`）。
 *
 * 它与排队是**两回事**：排队等一会儿就好，额度用尽只能等周期重置或加购。
 */
export declare const QODER_ERROR_QUOTA_EXCEEDED = "112";
/**
 * 一次失败里上游报出来的事实（信封层与 body 层都扫，所以字段在哪一层都不丢）。
 *
 * 这些字段是上游自己的词汇：`queueCount` / `retryAfterSeconds` /
 * `serviceAvailable` / `isQueued` 描述的是上游当下的容量状态。
 */
export interface QoderFailureFacts {
    /** 出现过的业务码（字符串化；码链可能不止一个，如 403 → 10605）。 */
    codes: string[];
    /** 出现过的 subCode。 */
    subCodes: string[];
    /** 收集到的错误消息文本（用于识别未带标准 subCode 的排队/容量提示）。 */
    messages?: string[];
    /** 排队人数（上游报「前面还有多少人在等」）。 */
    queueCount?: number;
    /** 上游建议的重试等待秒数。 */
    retryAfterSeconds?: number;
    /** 上游报的服务可用性。 */
    serviceAvailable?: boolean;
    /** 上游报「本次请求被排队」。 */
    isQueued?: boolean;
    /** 被排队的模型 key（上游的模型标识，不是 DSH 的公开 id）。 */
    modelKey?: string;
    /** 额度用尽时的购买页。 */
    pricingUrl?: string;
    /** 额度用尽时的升级页。 */
    upgradeUrl?: string;
    /** 上游报「额度已用尽」。 */
    quotaExceeded?: boolean;
}
/**
 * 扫一遍上游的失败载荷，把认得的字段收成事实。
 *
 * 为什么要扫而不是只取顶层：上游把这几个字段放在**不同层**（信封外层 / body /
 * body 里的 error / data / detail 对象，且其中某层还可能是再次 JSON.stringify 的字符串），
 * 而码是**一条链**（403 → 10605）。逐层找比猜位置可靠：猜错位置就等于把「排队」读成「凭据被拒」。
 */
export declare function qoderFailureFacts(roots: readonly unknown[]): QoderFailureFacts;
/**
 * 上游是不是在说「资源不足 / 排队中」。
 *
 * 认两种凭据：上游**点名**的（`RESOURCE_LIMIT` / `REOSURCE_LIMIT` / 10605）与 403 搭配的容量信号
 * （服务不可用 / 这次在排队 / 前面排了人 / 消息明说排队）。点名的凭据压过状态码——429 带上
 * RESOURCE_LIMIT 说的是「上游没容量」，不是「这个账号被限流」（与 kimi-code 把
 * 「引擎过载」从 429 里分出来是同一判断）；只有排队人数这种弱信号时，429 的含义
 * 不变，号池照旧冷却账号并轮转。
 */
export declare function isQoderResourceLimited(facts: QoderFailureFacts, status: number | undefined, detail?: string): boolean;
/** 判断一个 {@link LlmError} 是否是 Qoder 上游模型排队 / 资源不足引起的失败。 */
export declare function isQoderQueueFailure(error: unknown): boolean;
/**
 * 把一次失败（非 2xx 响应，或信封里的错误状态）分类成 DSH failure。
 *
 * 错误码是 harness 的共享词汇而不是本线路自己的：号池认得 `AUTH`
 * （「这个账号必须重新登录」），而重试集合不会捡起一次套餐拒绝。
 * Qoder 的业务码各有归处：
 *
 * - `103`（重复 request_id）不是可安全自动重试的状态（qodercli2api §8 原话）；
 * - `105`（Login expired）归 AUTH；
 * - `10605` / `RESOURCE_LIMIT`（上游排队、资源不足）归 **SERVER**——它描述的是
 *   上游容量，换账号与重新登录都救不了，退避重试才有意义（与 kimi-code 的
 *   「引擎过载」同一判断：过载不是账号被限流，所以不借 RATE_LIMIT 的语义）；
 * - `112`（额度用尽，带 pricingUrl）归 **QUOTA**——额度恢复前这一请求不可能成功，
 *   而 DSH 正是用这个码显示「当前请求的额度已用尽」。
 *
 * 剩下认不出原因的 403 仍然归 AUTH：那时「凭据被拒」是上游最常见的那一种。
 * 但把一次排队误报成「API 密钥无效」会让人去重建一把根本没坏的令牌，
 * 所以上面两条必须先于它判掉。
 */
export declare function classifyQoderFailure(status: number, detail: string): LlmError;
/**
 * 信封路径的失败分类。
 *
 * 上游把排队人数、`subCode` 这些事实放在**信封层**还是 body 里都可能（body 本身
 * 还是一段 JSON 字符串，要再解析一次），所以两处都扫：只读 body 会把「排队」读成
 * 「凭据被拒」。
 */
export declare function classifyQoderEnvelopeFailure(status: number, envelope: Record<string, unknown>): LlmError;
//# sourceMappingURL=mapper.d.ts.map