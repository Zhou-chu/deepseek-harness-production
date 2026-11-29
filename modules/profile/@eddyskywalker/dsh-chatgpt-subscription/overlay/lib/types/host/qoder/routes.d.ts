/**
 * Qoder（订阅）线路的 web 路由。
 *
 * 路由表与客户端 \`src/client/qoder/api.ts\` 里那一份是**同一个约定**，两边必须逐条对上：
 *
 * \`\`\`
 * GET  /status           -> QoderStatusDto（页面的唯一读口）
 * POST /settings         QoderSettingsUpdateDto -> QoderStatusDto
 * POST /accounts         { action, accountId } / { action:'strategy', strategy } -> QoderStatusDto
 * POST /login/start      { region } -> QoderLoginFlowStatus（设备流，仅全球区）
 * GET  /login/status     -> QoderLoginFlowStatus
 * POST /login/cancel     { } -> QoderLoginFlowStatus
 * POST /login/manual     { region, token } -> QoderStatusDto（请求体带 PAT，不在冻结契约里）
 * POST /adopt            { } -> QoderAdoptResultDto（裸 DTO；失败永不阻断）
 * POST /connection/test  { } -> QoderConnectionDto（裸 DTO）
 * POST /quota            { } -> QoderStatusDto（强制刷新额度）
 * POST /catalog/refresh  { } -> QoderStatusDto
 * \`\`\`
 *
 * 信封：除 \`/adopt\` 与 \`/connection/test\` 外一律 \`{ ok, value }\`（客户端的
 * \`createLineApi\` 会把信封拆掉；那两条路由的契约把 DTO 定在顶层，所以它们直接返回 DTO）。
 *
 * 同源校验不可省：每个 POST 都过 \`isSameOriginMutation\`，与兄弟线路同一份实现。
 *
 * 本文件**不持有任何凭据，也不算任何用量**：落盘与刷新交给 token-store / account-pool /
 * oauth / adopt，上游 I/O 交给 client.ts，缓存用量的累计是 adapter.ts 的累计器。
 * 它只做三件事：读设置、组装状态面、把同源的 POST 翻译成对上面那些模块的一次调用。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { AccountRotationStrategy } from '../../shared/account-pool-contracts.ts';
import { type QoderAccountSummaryDto, type QoderCacheStatsDto, type QoderQuotaSnapshotDto, type QoderRegion, type QoderStatusDto } from '../../shared/qoder-contracts.ts';
import { type QoderAccountPool } from './account-pool.ts';
import { type QoderModelEntry } from './model-catalog.ts';
import { QoderModelSettingsStore, type QoderModelSettings, type QoderPreferenceStore, type QoderSettingsPatch } from './token-store.ts';
/** 一个请求寻址的子路径（剥掉契约前缀）。 */
export declare function qoderSubPathOf(requestUrl: string): string;
/**
 * 设置来源：register 后端与文件后端形状不同，这里收敛成一个（与 step-code 同形）。
 */
export interface QoderSettingsSource {
    status(): QoderModelSettings | Promise<QoderModelSettings>;
    update(patch: QoderSettingsPatch): Promise<QoderModelSettings>;
}
/** 设置来源：register 后端优先，没有就落回凭据旁边的 JSON 文件。 */
export declare function qoderSettingsSource(preferences: QoderPreferenceStore | undefined, fallback: QoderModelSettingsStore): QoderSettingsSource;
export interface QoderRouteOptions {
    fetchFn?: typeof fetch;
    /** 本插件是否正在服务这条 Provider 路由；每次状态都重新读。 */
    serving?: boolean | (() => boolean);
    /** 路由被别的适配器占用时的诊断文案；每次状态都重新读。 */
    conflict?: string | null | (() => string | null);
    /** 号池；本进程装了才有。 */
    accountPool?: QoderAccountPool;
    /** 环境变量读取处；缺省 process.env，且**调用时**读取。 */
    env?: NodeJS.ProcessEnv;
}
/** 号池切片的收紧形状（本线路状态面实际持有的那一部分）。 */
export interface QoderPoolSlice {
    accounts: QoderAccountSummaryDto[];
    rotationStrategy: AccountRotationStrategy;
    activeAccountId?: string;
}
export interface QoderStatusSources {
    options: QoderRouteOptions;
    settings: QoderSettingsSource;
    /** 下一次登录要用的区域。 */
    region: QoderRegion;
    /** 号池切片：唯一装配它的地方是 account-pool 的 qoderPoolStatusSlice（这里只收紧形状）。 */
    pool: QoderPoolSlice;
    /** 本次读到的账号（卡片渲染用，不带任何凭据）。 */
    account: QoderAccountSummaryDto | null;
    /** 这个部署当前的模型目录（缓存读，轮询不联网）。 */
    catalog: readonly QoderModelEntry[];
    /** 本进程为当前账号记住的额度快照。 */
    quota: QoderQuotaSnapshotDto | null;
    /** 本次应答背后是否正在刷新额度。 */
    quotaRefreshing: boolean;
    /** 本次应答背后是否正在刷新模型目录（客户端据此排一次补读）。 */
    catalogRefreshing: boolean;
    /** 上一次额度读失败的原因；没有快照可渲染时为 null。 */
    quotaError: string | null;
    /** 本进程累计的缓存用量；尚无样本时为 undefined（客户端据此渲染占位符）。 */
    cacheStats: QoderCacheStatsDto | undefined;
}
/**
 * 组装 \`QoderStatusDto\`。
 *
 * 号池读不出来不能带倒整张卡：连接那一半仍然值得渲染，只是账号列表是空的。
 */
export declare function getQoderStatus(sources: QoderStatusSources): Promise<QoderStatusDto>;
/**
 * 注册本线路的路由。
 *
 * 本文件不持有凭据：账号的落盘与轮转在号池，凭据由号池镜像。
 * 设置的唯一写入点是 \`POST /settings\`。
 */
export declare function registerQoderRoutes(ctx: Context, settings: QoderSettingsSource, options?: QoderRouteOptions): () => void;
/**
 * 插件启动时的一次目录预热（**非阻塞**，调用方不许 await）。
 *
 * 解决的问题见 client.ts 的 {@link warmQoderModelCatalog}：`cachedCatalog` 是进程内
 * 的，宿主重启后它是空的，而磁盘快照里明明躺着上一次的真实目录；在用户第一次打开
 * 设置页之前，`adapter.listModels` 读到的就是随包兜底表（15 条缺省模型），模型
 * 选择器于是先把这一大片假模型摊出来，点一下设置页才恢复正常。
 *
 * 这里是**宿主侧的那一层**，它做三件 client.ts 不该知道的事：
 *
 * 1. **凭据从号池来**（`getQuotaReadTarget`，与 `refreshCatalog` 同一个入口）：
 *    目录是区域的属性，而哪个区域要看池里当前该展示的那一行。没有池、池里没有账号、
 *    取凭据失败——三种情况都安静返回，不预热，**不报错**。
 * 2. **对比预热前后的指纹**，只有目录真的换了才发 `llm/adapters-updated`：这条与
 *    `refreshCatalogAndAnnounce` 是同一条判词（client.ts 的 qoderCatalogFingerprint），
 *    否则「目录变了没有」会在两条路径上给出两个答案。绝大多数启动里快照与上游一致，
 *    一次事件都不发。没有快照时变化当场就发生；有快照时预热不等网络，变化是晚到的，
 *    由 {@link observeQoderCatalogChange} 补发（两边都以同一份指纹为基线，不会重复）。
 * 3. **全程吞错**：预热是尽力而为，它没有资格让插件装载或首次状态应答失败。
 */
export declare function warmQoderCatalogOnStartup(ctx: Context, options?: QoderRouteOptions): Promise<void>;
//# sourceMappingURL=routes.d.ts.map