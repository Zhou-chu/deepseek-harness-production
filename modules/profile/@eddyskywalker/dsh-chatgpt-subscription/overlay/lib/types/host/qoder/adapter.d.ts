/**
 * Qoder（订阅）线路的 DSH 适配器。
 *
 * 形状与 Step Code / GLM 同构（\`extends LlmAdapter\`：listModels / resolveModel /
 * prepareCall / stream / catalog / credentialFor），但它**不碰任何协议细节**：
 *
 * - 请求体、流解析、用量与错误分类全部来自 \`./mapper.ts\`；
 * - COSY 签名与 body 编码全部来自 \`./cosy.ts\`；
 * - URL 与目录缓存全部来自 \`./client.ts\`；
 * - 目录的归一化全部来自 \`./model-catalog.ts\`。
 *
 * 也就是说本文件只回答三件事：**这一行请求用哪个目录行**、**用哪把凭据**、
 * **失败之后换不换账号**。任何一份签名、编码或 JSON 解析在这里出现第二遍，
 * 就等于给线路造了第二条会漂移的真相。
 *
 * 三处刻意如此：
 *
 * 1. **凭据只在 \`credentialFor()\` 一处取。** 有号池时轮转（核心自己处理刷新），
 *    没有池时读单凭据存储（无头 host 与测试的形态）。
 * 2. **请求路径不联网。** 目录只读 \`client.ts\` 的进程内缓存，随包目录兜底；
 *    实时目录是 \`/catalog/refresh\` 与登录/adopt 的产物。
 * 3. **缓存用量在本进程累计。** 累计器住在本文件（流的末端是唯一知道用量帧的地方），
 *    \`/status\` 由 \`readQoderCacheStats()\` 读它；路由不另算第二套口径。
 */
import { LlmAdapter, type GenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { type AttachmentImageReader } from '../common/request-images.ts';
import { clearCachedQoderModelCatalog, type QoderUpstreamCredential } from './client.ts';
import { type QoderModelEntry } from './model-catalog.ts';
import { QoderCredentialStore, QoderModelSettingsStore, type QoderPreferenceStore } from './token-store.ts';
import type { QoderAccountPool } from './account-pool.ts';
import { PROVIDER_ID, PROVIDER_NAME } from './types.ts';
import type { QoderCacheStatsDto, QoderRegion } from '../../shared/qoder-contracts.ts';
/**
 * 这条路由的瞬时故障重试策略，与兄弟线路逐字一致。
 *
 * 刻意不在集合里：AUTH（被拒的 token 每次都一样，而它只能重新授权）、
 * PROVIDER_ERROR（400 或套餐拒绝）、ABORTED（调用方自己取消）。
 */
export declare const QODER_RETRY_POLICY_CONFIG: {
    mode: 'normal';
    maxRetries: number;
    retryableCodes: string[];
    backoff: {
        initialDelayMs: number;
        maxDelayMs: number;
        jitterRatio: number;
    };
};
/** 上游没有给 Retry-After 时，一次 429 按 5 分钟冷却。 */
export declare const QODER_POOL_COOLDOWN_MS: number;
/**
 * 这个部署能调的模型：**进程内缓存优先、随包目录兜底，请求路径上绝不联网**。
 *
 * 实时目录由 \`/catalog/refresh\`、登录/adopt，以及 \`GET /status\` **应答背后**
 * 的那次自动刷新产生（见 routes.ts）；本函数自己一次请求都不发——
 * 让每一次模型解析都去打上游只会把设置页变成一条压测。
 */
export declare function cachedQoderModelCatalog(region: QoderRegion): readonly QoderModelEntry[];
/**
 * 一行的白名单该按哪一套规则收敛；**口径只有这一处**。
 *
 * 适配器的过滤（listModels）与状态面的勾选标记（getQoderStatus）都从这里读，
 * 免得两边各写一份「兜底阶段要不要按白名单筛」而慢慢漂开。
 *
 * - 实时目录：按白名单收敛 + 过滤（上游下线一个模型后，那份残留 id 不该再占名额，
 *   也不该让「已选 N / M」的分子大于目录条目数）；
 * - 兜底表：**不按白名单筛**，全部返回（它是能力占位，且与白名单不是同一套 id
 *   词汇表——见 client.ts 的 qoderCatalogIsLive）；
 * - `[]`（用户明确全关）与 `null`（不过滤）在两种阶段下的含义都不变：全关就是全关。
 *
 * @param stored 用户存下来的选择（三态）。
 * @param live   当前拿到的是实时目录（true）还是随包兜底表（false）。
 * @param catalog 当前这一份目录（兜底阶段它只用来决定「有没有条目可给」）。
 * @returns 收敛后的白名单；`null` = 不过滤。
 */
export declare function convergeQoderSelection(stored: readonly string[] | null, live: boolean, catalog: readonly QoderModelEntry[]): string[] | null;
/**
 * 设置卡片渲染的模型总数（hub 概览用；取两区随包表的较大者）。
 *
 * ⚠ 它**不带区域**，所以只适合当「这条线路大概有几个模型」的量级读数。
 * 需要与勾选收敛对齐时用 {@link cachedQoderModelCatalog}（按区取，分子分母同源）。
 */
export declare function qoderCatalogSize(): number;
/** 记下一次请求的用量（流读到终止帧之后调用）。 */
export declare function rememberQoderCacheUsage(usage: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
}): void;
/**
 * 卡片要的那份切片；**尚无样本时返回 undefined**。
 *
 * 「还没有样本」与「样本全都没命中」必须能被区分：契约里 \`cacheStats\` 是可选的，
 * 客户端把缺失渲染成占位符、把 0 渲染成真实的 0%，所以这里绝不下发一个全 0 的对象。
 */
export declare function readQoderCacheStats(): QoderCacheStatsDto | undefined;
/** 一行请求要用的凭据：发请求只需要 client.ts 认得的那份切片。 */
export interface QoderPickedCredential {
    /** 号池里的账号 id；无池（单凭据路径）时为 null。 */
    accountId: string | null;
    credentials: QoderUpstreamCredential;
}
export interface QoderAdapterOptions {
    fetchFn?: typeof fetch;
    attachments?: AttachmentImageReader;
    /** 多账号号池；缺省走单凭据路径（无头 host 与测试）。 */
    accountPool?: QoderAccountPool;
}
/**
 * Qoder（订阅）线路的 LlmAdapter 实现。
 *
 * 请求面只有一个：COSY 签名的 SSE 对话端点（两区同一协议面，区域由凭据决定），
 * 所以本文件里**没有**协议面判定——URL 由 client.ts 从凭据的区域得出。
 */
export declare class QoderAdapter extends LlmAdapter {
    private readonly store;
    private readonly modelSettings;
    private readonly preferences;
    private readonly accountPool;
    private readonly options;
    constructor(store?: QoderCredentialStore, modelSettings?: QoderModelSettingsStore, preferences?: QoderPreferenceStore, options?: QoderAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    imageRequestTarget(_provider: string, _model: string, image: ImageAttachmentRef): {
        width: number;
        height: number;
        maxBytes: number;
    };
    private settings;
    /** 这个部署的目录行（缓存优先，请求路径不联网）。 */
    private catalog;
    /**
     * 这一行请求用哪份凭据。
     *
     * 有池时轮转（核心自己做刷新）；没有池时读单凭据存储（无头 host 与测试的形态）。
     */
    private credentialFor;
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
    /**
     * 当前模型在上游排队（RESOURCE_LIMIT / 10605）时，按已启用模型的环序挑下一个候选。
     *
     * 只在实时目录上存在明确多模型时做轮询切换；仅剩兜底表（无实时目录）且没有显式
     * 白名单时不盲切，避免冷启动在未知目录上空转。
     */
    private nextQueuedFallbackModel;
    /**
     * 一次请求的完整往返：选账号 → 定目录行 → 编码+签名 → 发 → 解析信封流。
     *
     * 账号轮转与模型排队轮询都在首包送出前完成：
     *
     * - 429 / QUOTA / AUTH（不论来自 HTTP 状态码还是 HTTP 200 的首帧错误信封）会把当前账号
     *   移出本次请求，由池里下一个可用账号重试；
     * - 上游报模型排队（10605 / RESOURCE_LIMIT / REOSURCE_LIMIT）时，按本线路已启用模型列表
     *   顺序轮询切换到下一个可用模型；所有候选都排队时立即上抛，不附带超长退避等待以免卡住手动切换。
     *
     * 编码与签名的顺序是协议事实（inference-protocol.md §3-§4）：先 JSON.stringify
     * 一次拿到字节，codec 编码这同一份字节，签名覆盖编码后的字符串——任何中间的
     * 一道 re-marshal 都会让签名的字节与发送的字节漂移。
     */
    private requestStream;
}
export { clearCachedQoderModelCatalog, PROVIDER_ID, PROVIDER_NAME };
//# sourceMappingURL=adapter.d.ts.map