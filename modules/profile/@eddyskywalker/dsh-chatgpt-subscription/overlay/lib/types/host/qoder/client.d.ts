/**
 * Qoder（订阅）线路的上游 I/O：模型目录 + 额度 + userinfo + PAT 兑换 + 令牌刷新。
 *
 * 本文件只做两件事：**把请求发到上游**，以及**把上游的载荷翻译成本线路的形状**。
 * 对话传输（编码 body、拆信封流）不在这里——那是 mapper.ts / adapter.ts 的活。
 *
 * ---------------------------------------------------------------------------
 * 三条必须记住的上游事实（逐字证据在每处注释里）
 * ---------------------------------------------------------------------------
 *
 * 1. **目录与对话都要 COSY 签名。** 模型列表是一个带 COSY 头的 GET（无 body；
 *    签名里 body 分量是空串）。OpenAPI 面（PAT 兑换 / userinfo / 额度 / 设备轮询）
 *    是 plain Bearer，不签名（pi-provider 的全部 openapi 调用一致）。
 * 2. **COSY 版本落后会拿到缩减目录。** 版本每日跟随 Qoder CLI 的 release feed
 *    （pi-provider cosy-version.ts 同一设计），失败回落随包版本。
 * 3. **额度失败绝不影响模型请求。** 额度是非公开个人端点（计划 §5、§9 风险 1），
 *    它的一切都返回**值**（QoderQuotaRead），没有一条路径把错误抛给调用方之外的边界。
 *
 * ---------------------------------------------------------------------------
 * 注入缝
 * ---------------------------------------------------------------------------
 * 每个网络函数都接受 fetchFn（默认 fetch）与 env（默认 process.env），且 env
 * **在调用时**读取（不是模块加载时），这样单测不碰真实网络也不碰真实凭据。
 */
import type { QoderQuotaSnapshotDto, QoderRegion } from '../../shared/qoder-contracts.ts';
import { type QoderCosyIdentity } from './cosy.ts';
import { type QoderModelEntry } from './model-catalog.ts';
export interface QoderRequestOptions {
    /** 测试缝。默认 fetch。 */
    fetchFn?: typeof fetch;
    signal?: AbortSignal;
    /** 环境变量读取处。默认 process.env，且**调用时**读取。 */
    env?: NodeJS.ProcessEnv;
}
/** 错误详情去控制字符并截断（卡片与日志共用同一口径）。 */
export declare function qoderErrorDetail(text: string, limit?: number): string;
/**
 * 本线路发上游请求需要的那份凭据切片。
 *
 * 这是**号池凭据的结构化超集**：account-pool.ts 的 QoderCredentials 加了来源与
 * 落盘字段，而本文件的每个函数都能直接吃号池交出来的凭据，而不必认识池。
 */
export interface QoderUpstreamCredential {
    readonly accessToken: string;
    readonly region: QoderRegion;
    readonly uid: string | null;
    readonly email: string | null;
    readonly accountName: string | null;
    readonly organizationId?: string | null;
    readonly organizationTags?: readonly string[];
    readonly dataPolicyAgreed?: boolean;
}
/**
 * 凭据切片 → COSY 身份。
 *
 * UserInfo 的字段顺序**固定**（uid / security_oauth_token / name / aid / email，
 * 逐字 pi-provider \`cosy.ts\` 的 UserInfo 形状）：它原样进 AES 明文，而官方算法
 * 对 raw 字符串原样处理（docs/oauth.md §5），所以这里手写键序而不是 JSON.stringify
 * 一个对象——后者的键序是实现细节，不是协议事实。
 */
export declare function qoderCosyIdentityOf(credentials: QoderUpstreamCredential, env?: NodeJS.ProcessEnv): QoderCosyIdentity;
/** OpenAPI 面请求的头（plain Bearer，不签名；逐字 pi-provider pat.ts 的头集）。 */
export declare function qoderOpenapiHeaders(credentials: {
    accessToken: string;
}): Record<string, string>;
/** 一个值是不是合法的 x.y.z 版本串。 */
export declare function isQoderCliVersion(value: unknown): value is string;
/** x.y.z 的数字比较。 */
export declare function compareQoderCliVersions(a: string, b: string): number;
/**
 * 当前签名用的 COSY 版本：缓存里更新的 CLI release 优先，否则随包回落。
 * 同步且**无网络**；刷新发生在 {@link refreshQoderCosyVersion}。
 */
export declare function getQoderCosyVersion(): string;
/**
 * 跟随 Qoder CLI 的最新 release（每日最多一次，失败完全容忍）。
 *
 * 逐字 pi-provider \`refreshGatewayCosyVersion\` 的设计：网关给 COSY 版本落后的客户端
 * 发**缩减的**模型目录，所以签名身份要跟着 CLI 走；但任何失败（离线、坏载荷、更旧的
 * tag）都回落到既有版本——签名绝不依赖这次 fetch 成功。
 */
export declare function refreshQoderCosyVersion(options?: QoderRequestOptions & {
    force?: boolean;
}): Promise<void>;
/** 测试用：清掉进程内版本缓存。 */
export declare function clearQoderCosyVersionCache(): void;
/** 模型列表 URL。 */
export declare function qoderModelListUrl(region: QoderRegion, env?: NodeJS.ProcessEnv): string;
/** 对话 URL（adapter 用；拼在这里，全局只有这一处）。 */
export declare function qoderChatUrl(region: QoderRegion, env?: NodeJS.ProcessEnv): string;
/**
 * 目录里的一条模型（host 内部形状 = 能力行；只含端点真的报了的字段装配出来的结果）。
 * 与 step-code 的 StepCodeCatalogEntry 不同：本线路的解析直接产出能力行
 * （{@link parseQoderModelListing}），缓存里放的就是它。
 */
export type QoderCatalogEntry = QoderModelEntry;
/** 无凭据 / 失败 / 离线时目录为空：调用方回落随包表，而不是抛错。 */
export declare function fetchQoderModelCatalog(credentials: QoderUpstreamCredential, options?: QoderRequestOptions): Promise<QoderCatalogEntry[]>;
/** 本进程当前记住的目录（纯内存读，不触发任何网络请求）。 */
export declare function getCachedQoderModelCatalog(region?: QoderRegion): readonly QoderCatalogEntry[];
/**
 * 本进程此刻拿到的目录是**实时目录**（上游真的答过）还是**随包兜底表**。
 *
 * 这条判定必须单独导出、口径只有一处，因为下游对它有两个消费者而两处的后果都很具体：
 *
 * - `adapter.listModels` 与状态面的勾选标记要知道「这一份目录是不是这个账号真实可用的
 *   集合」，才知道用不用用户的白名单去筛它（见下面的「两套 id 词汇表」）；
 * - 任何自己拼「缓存有没有 / 是不是空」的地方都会与它漂：一处按 `undefined` 判空、
 *   另一处按「条目数为 0」判空，兜底表就会被当成本账号的真实目录。
 *
 * -------------------------------------------------------------------------
 * 两套 id 词汇表（这是缺陷 1 的证据，别再合并它们）
 * -------------------------------------------------------------------------
 * 用户的白名单是在设置卡片上对着**实时目录**勾出来的 id，而实时目录的 id 就是上游
 * `display_name` 去空白（model-catalog.ts `toQoderModelId`）；随包兜底表照录
 * pi-provider 的静态表，同一批模型在两边**叫法不同**：
 *
 * | 实时目录（用户勾的） | 随包兜底表 |
 * | --- | --- |
 * | `DeepSeek-Flash` | `DeepSeek-V4-Flash` |
 * | `Qwen3.8-Flash` | `Qwen3.8-Max` / `Qwen3.7-Plus` |
 * | `Ultimate` | `Ultimate`（少数恰好同名） |
 *
 * 所以「用白名单去筛兜底表」这件事在冷启动时必然收敛成空集，而 `listModels` 返回空
 * 会让 DSH 把整个 provider 分组过滤掉——选择器里连 Qoder 都不剩。
 *
 * @param region 要判定的区域（目录是区域的属性，别的区域的缓存不算数）。
 */
export declare function qoderCatalogIsLive(region: QoderRegion): boolean;
/** 清掉内存目录、快照 scope 与在飞的去重。 */
export declare function clearCachedQoderModelCatalog(): void;
/**
 * 当前进程的目录缓存是否「需要（或应该）拉一次」：空缓存、别的区域的缓存、
 * 或者已经旧到过了 {@link CATALOG_CACHE_TTL_MS}。
 *
 * 之所以把这条判定单独导出，是因为它有两个消费者而只能有一份口径：设置卡片的
 * `GET /status` 要在应答背后决定「这次要不要顺手拉一次」，而不是每条路径
 * 各写一遍「有没有缓存 / 过没过期」。判定口径分叉的那种后果很具体——一处按
 * `undefined` 判空、另一处按「条目数为 0」判空，于是空数组缓存永远被判成
 * 「有缓存，不用拉」，选择器就永远停在兜底表上。
 *
 * 读的是与 {@link loadQoderModelCatalog} **同一个** `cachedCatalog` 与其
 * `fetchedAt`，所以「这里说不用拉」与「那边会直接命中缓存」是同一件事。
 * 纯读：不联网、不写缓存、不改任何状态，因此可以在应答路径上随手调用。
 *
 * @param region 要判定的区域（目录是区域的属性，别的区域的缓存不算数）。
 * @param now    当前时刻；显式传入是为了让「过期」这件事在测试里可确定。
 */
/**
 * 缓存目录的写入时刻（Unix 毫秒），没有缓存时为 undefined。
 *
 * 给「过期判定」的测试一个**确定**的基准：测试原先在 await 返回后用
 * `Date.now()` 去推边界，而缓存里的 `fetchedAt` 是稍早一次 `Date.now()`，
 * 两次读时钟之间的毫秒差会让「差一毫秒到期仍算新鲜」这条断言偶发翻车。
 * 读的是与 {@link qoderCatalogNeedsRefresh} 同一个字段，纯读、无副作用。
 */
export declare function qoderCatalogFetchedAt(region: QoderRegion): number | undefined;
export declare function qoderCatalogNeedsRefresh(region: QoderRegion, now?: number): boolean;
/**
 * 进程内实时目录的指纹：还没有实时目录（只有随包兜底表）时是空数组的序列化。
 *
 * 「这次刷新有没有真的换掉目录」的判定**只有这一处**。它有两个调用方，而两处
 * 判错的后果都很具体：
 *
 * - `routes.ts` 的刷新路径在这一条上决定发不发 `llm/adapters-updated`：这张卡片
 *   每 60 秒轮询一次，无条件发就等于让模型选择器每拍重建一遍；
 * - `index.ts` 的**启动预热**同样要发一次，而且启动那一刻根本没有任何订阅方在等，
 *   发早发晚都不影响正确性——但它与刷新路径必须是同一句判词，否则「目录变了没有」
 *   在两条路径上会给出两个答案。
 *
 * 用 id 序列而不是数组引用：{@link loadQoderModelCatalog} 命中缓存时会把**同一个
 * 数组**交回来，按引用比较永远相等，那样「目录真的变了」就永远判不出来。
 *
 * @param region 要取指纹的区域（目录是区域的属性，别的区域的缓存不算数）。
 */
export declare function qoderCatalogFingerprint(region: QoderRegion): string;
/**
 * 启动预热：把上一次落盘的真实目录**立刻**放回进程内缓存，再让上游刷新跑在背后。
 *
 * ---------------------------------------------------------------------------
 * 为什么要在启动时预热
 * ---------------------------------------------------------------------------
 * `cachedCatalog` 是进程内的，宿主一重启它就是空的；而此时磁盘快照
 * （`<DSH_HOME>/storages/qoder-global-catalog.json`）里明明躺着上一次的真实目录。
 * 没有预热时，唯一把它读回来的入口是 `loadQoderModelCatalog`，而它只被设置页的
 * `GET /status` / 登录 / adopt / `POST /catalog/refresh` 调用——于是**启动之后、
 * 用户第一次打开设置页之前**，`adapter.listModels` 读到的是随包兜底表（全球区
 * 15 条），模型选择器就把这一大片缺省模型摊在用户面前；等设置页被打开、那次
 * 应答背后的刷新落地，它才换成真实的两条。用户看到的是「重启后先冒出一堆假模型，
 * 点一下设置页才正常」。
 *
 * 预热把这段空窗压到进程启动的第一拍：快照是本地读，几十毫秒内就位。
 *
 * ---------------------------------------------------------------------------
 * 为什么不能 await（调用方必须 `void ... .catch()`）
 * ---------------------------------------------------------------------------
 * 第二段（`loadQoderModelCatalog`）在**没有快照**的机器上就是一次真实的上游请求：
 * 它会跟随 COSY 版本、签一次名、打一次目录端点，超时上限是 `DISCOVERY_TIMEOUT_MS`。
 * 把它 await 在插件装配里，等于让整个宿主插件的装载挂在一条可降级的网络请求上——
 * 离线、上游抽风、代理没起来，都会变成「插件装不上」，而这条线路在没有目录时本来
 * 就有一张随包兜底表可用。所以：预热是**尽力而为**，失败一律吞掉，调用方不等待。
 *
 * 有快照时它不会等网络：快照回填之后 `loadQoderModelCatalog` 走的是「陈旧缓存
 * 立刻返回 + 后台刷新」那条路（见该函数），所以正常机器的预热是毫秒级的。
 *
 * @param credentials 预热用的凭据切片。没有账号时调用方不该调用本函数。
 * @param options     与其它上游函数同一套注入缝（fetchFn / env）。
 * @returns **快照回填之后、网络刷新之前**那份目录的指纹，也就是这次预热里「上游那一版
 *   将要顶替掉的是什么」。调用方拿它当比较基线：与它不同才算「目录真的变了」。
 *   只为发一次事件而返回它，而不是让调用方自己再取一次——那样它取到的是回填**之前**
 *   的空目录，冷启动时永远「变了」，等于每次启动都无条件发事件。
 *   预热失败时返回回填后（可能仍为空）的指纹。
 */
export declare function warmQoderModelCatalog(credentials: QoderUpstreamCredential, options?: QoderRequestOptions): Promise<string>;
/**
 * TTL 缓存 + in-flight 去重 + 磁盘快照的目录读取（三层各解决一件事，
 * 照抄 step-code/client.ts 的同名结构）：
 *
 * - **TTL**：目录不是快变数据；
 * - **in-flight 去重**：同一个区域上并发的两个调用共用一次请求；
 * - **磁盘快照**（catalog-snapshot.ts）：冷启动不等网络；快照按区域分文件。
 *
 * force: true 跳过缓存与快照直接重取（设置卡片的「刷新」按钮用）。
 */
export declare function loadQoderModelCatalog(credentials: QoderUpstreamCredential, options?: QoderRequestOptions & {
    force?: boolean;
}): Promise<QoderCatalogEntry[]>;
/** 上游 userinfo 的账号事实。 */
export interface QoderUserInfo {
    userID: string;
    email: string;
    name: string;
    organizationId?: string;
    organizationTags?: string[];
    dataPolicyAgreed?: boolean;
}
/**
 * GET {openapi}/api/v1/userinfo（Bearer job token；best-effort 字段读取，
 * 逐字 pi-provider pat.ts \`fetchUserInfo\` 的字段名）。
 *
 * 失败**抛错**（与目录不同）：调用方是登录/刷新路径，一把读不出 userinfo 的 token
 * 在 CN 会被推理面拒成「Login expired」（105），让调用方知道比静默兜底诚实。
 */
export declare function fetchQoderUserInfo(accessToken: string, region: QoderRegion, options?: QoderRequestOptions): Promise<QoderUserInfo>;
/** PAT 兑换的返回值。 */
export interface QoderJobTokenExchange {
    /** 短期 job token（\`jt-...\`）。 */
    token: string;
    /** job refresh token（\`jrt-...\`）；上游没给时为 null。 */
    refreshToken: string | null;
    /** 过期时刻（Unix 毫秒，已含安全边）。 */
    expiresAt: number;
}
/**
 * 一次 PAT 兑换的失败，带 HTTP 状态（调用方据此分类「token 被拒」与「瞬时故障」）。
 */
export declare class QoderPatExchangeError extends Error {
    readonly status: number;
    /** 兑换打的是哪个区（区域猜错是这类 400 最常见的真因）。 */
    readonly region: QoderRegion;
    constructor(message: string, status: number, region: QoderRegion);
}
/**
 * 上游对这个状态的回答是否在说「这把 token 不认」。
 *
 * 四个区共用一套语义：400 BadRequest 是服务端读完了 `personal_token` 才发现它
 * 不被接受（缺字段、写错字段名、空体也是 400，但那种请求来自别的实现，不来自这里）；
 * 401/403 是鉴权拒绝；404 是这套部署上没有这个 token。
 */
export declare function qoderPatRejectionStatus(status: number): boolean;
/**
 * POST {openapi}/api/v1/jobToken/exchange，体 \`{"personal_token":"<pt-...>","machine_id":…}\`。
 *
 * PAT 不能直接鉴权，必须先兑换（docs.qoder.com/cli/authentication + pi-provider pat.ts）。
 * 失败抛 {@link QoderPatExchangeError}（登录路径要如实告诉用户 PAT 被拒）。
 *
 * **`machine_id` 是官方 CLI 1.1.74 的请求体字段**（qodercli2api `docs/oauth.md` §3：
 * `getMachineIdentityRequestFields` 为 exchange/refresh 补上既有 machine_id，
 * 没有 UMID 时不补 machine_token，也不拿 machine_id 冒充它）。早先按 pi-provider
 * 只发 `personal_token` 的形状在实测里仍可能被服务端接受，但没有理由不发这个官方字段。
 */
export declare function exchangeQoderJobToken(personalToken: string, region: QoderRegion, options?: QoderRequestOptions): Promise<QoderJobTokenExchange>;
/**
 * POST {center}/algo/api/v3/user/refresh_token（Bearer access + \`{"refreshToken"}\`）。
 *
 * 逐字 pi-provider \`refreshQoderTokenForMode\` 的请求形状（live 验证）。
 * 失败抛错由调用方（号池的 refresh 钩子）分类。
 */
export declare function refreshQoderAccessToken(credentials: {
    accessToken: string;
    refreshToken: string;
}, region: QoderRegion, options?: QoderRequestOptions): Promise<QoderJobTokenExchange>;
/** 一次额度读取的结果；失败以值返回而不是抛出（路由据此下发 quotaError）。 */
export type QoderQuotaRead = {
    ok: true;
    snapshot: QoderQuotaSnapshotDto;
} | {
    ok: false;
    error: string;
};
/**
 * 归一化一份额度载荷。
 *
 * 一只桶都不认识时返回 undefined（上游改版或账号没有套餐）——快照不下发，
 * 卡片显示「读不出来」而不是一张全空的卡。缺失的数字保持缺失，**绝不发明**
 * （技能规约「零不是未知」）。
 */
export declare function normalizeQoderQuotaSnapshot(value: unknown, region: QoderRegion, fetchedAt?: number): QoderQuotaSnapshotDto | undefined;
/** 某账号最近一次读到的额度快照（纯内存读；号池装配摘要时用）。 */
export declare function getCachedQoderQuotaFor(accountId: string): QoderQuotaSnapshotDto | undefined;
/** 测试与登出用：清掉内存额度缓存。 */
export declare function clearCachedQoderQuota(): void;
/**
 * GET {openapi}/api/v2/quota/usage（Bearer job token）。
 *
 * ⚠ 非公开个人端点（计划 §5、§9 风险 1）。TTL 缓存 + 在飞去重；失败以值返回。
 * \`cacheKey\` 是号池账号 id：快照记在**账号**名下，额度跟着账号走。
 */
export declare function loadQoderQuota(credentials: QoderUpstreamCredential, options?: QoderRequestOptions & {
    force?: boolean;
    cacheKey?: string;
}): Promise<QoderQuotaRead>;
//# sourceMappingURL=client.d.ts.map