/**
 * Qoder（订阅）线路的模型目录：目录解析、能力装配、随包兜底表。
 *
 * 存在的原因是本线路的一条硬规则（与兄弟线路同源）：**能力不得从模型名推断**。
 * 能力字段一律来自 `GET {base}/algo/api/v2/model/list?Encode=1` 的端点字段
 * （`is_vl` / `is_reasoning` / `thinking_config` / `context_config`），拿不到的走区域兜底。
 *
 * ## 随包兜底表
 *
 * 与 step-code 不同，本线路**有**一张随包表：Qoder 的目录请求需要 COSY 签名，
 * 没登录就拿不到目录，而官方 CLI 要求先登录才可用——随包表让「还没登录」的
 * 选择器不为空。表的内容照录 pi-provider-qoder `src/catalog.ts` 的
 * `staticModels` / `staticCnModels`（逐条在注释里给出处）；它是**能力兜底**，
 * 不是权威列表——登录后的运行时目录随时顶替它（client.ts 的缓存与快照）。
 *
 * 真正保证「取不到目录时选择器不为空」的另一半是 {@link undeclaredQoderModelEntry}：
 * 上游给什么 id 就以未声明行进入目录，不猜窗口、不认图、不发档位。
 */
import type { QoderModelOption, QoderReasoningEffort, QoderRegion } from '../../shared/qoder-contracts.ts';
/**
 * 一行模型能力。与 `QoderModelOption` 同义，去掉的只是「用户设置」那一半
 * （见 {@link catalogModelOptions}）。多了两个只在 host 侧有意义的字段：
 * `upstreamKey`（线上请求用的上游 `key`，与公开 id 是两回事）与
 * `source`（`X-Model-Source` 头与 `model_config.source` 的取值）。
 */
export interface QoderModelEntry {
    /** 公开 id：上游 `display_name` 去空白。 */
    id: string;
    /** 显示名（上游 `display_name` 原样）。 */
    name: string;
    /** 上行请求用的上游 key（`X-Model-Key` 与 `model_config.key`）。 */
    upstreamKey: string;
    /** 模型来源（`X-Model-Source`，通常 `system` 或 `custom`；pi-provider stream.ts）。 */
    source: string;
    /** 一句话能力描述：思考形态 / 可选档位 / 输入模态 / 上下文窗口。由 {@link describeQoderModel} 生成。 */
    hint: string;
    /** 服务该模型的区域。 */
    regions: readonly QoderRegion[];
    /** 该模型是否推理模型（目录 `is_reasoning` / `thinking_config` 存在）；`model_config` 照它填。 */
    reasoning: boolean;
    /** 该模型**真实**接受的思考档位梯子；空数组 = 不发任何思考控制字段。 */
    reasoningEfforts: readonly QoderReasoningEffort[];
    /** 思考能否关闭（目录 `thinking_config.disabled` 存在与否）。 */
    thinkingDisableable: boolean;
    /** 是否接受 image 输入（目录 `is_vl`）。 */
    supportsImages: boolean;
    /** 上下文窗口：`context_config` 里最大的 `token_count`，没有时走区域兜底。 */
    defaultContextWindow: number;
    /** 调用方不指定输出上限时的输出上限（目录不报，取文档化上限 131072）。 */
    defaultMaxTokens: number;
    /** 上游描述；没有逐字来源时为 null（不编文案）。 */
    description: string | null;
}
/** 一行能力去掉 `hint` 的样子：hint 由 {@link withHint} 从其余字段生成，不手写。 */
export type QoderModelFacts = Omit<QoderModelEntry, 'hint'>;
/**
 * 上游 `/algo/api/v2/model/list` 的一个条目（**任何字段都可能缺失**）。
 *
 * 逐字 pi-provider `catalog.ts` 的 `QoderModelEntry`。`max_input_tokens` 是陈旧的
 * 180K 地板（pi-provider 注释：even for models that accept 1M-token prompts），
 * 所以上下文窗口只信 `context_config` 里最大的 `token_count`。
 */
export interface QoderUpstreamModelRecord {
    key?: unknown;
    enable?: unknown;
    display_name?: unknown;
    max_input_tokens?: unknown;
    context_config?: unknown;
    is_vl?: unknown;
    is_reasoning?: unknown;
    thinking_config?: unknown;
    source?: unknown;
    description?: unknown;
}
/**
 * 上游 `display_name` → 公开模型 id：去掉全部空白字符
 * （逐字 pi-provider `toQoderModelId`：`replace(/\s+/g, "")`）。
 */
export declare function toQoderModelId(displayName: string | undefined): string;
/** 上游 `context_config` → 上下文窗口：所有选项里最大的 `token_count`（pi-provider `contextWindowFromCatalog`）。 */
export declare function contextWindowFromRecord(record: QoderUpstreamModelRecord, region: QoderRegion): number;
/**
 * 上游 `thinking_config` → 本线路的档位梯子。
 *
 * 逐字 pi-provider `buildThinkingLevelMap` 的两种形态：
 *
 * - **effort 形态**：`thinking_config.enabled.efforts` 的键集就是这个模型完整的档位集合
 *   （`none`/关闭值不在这个集合里，它在 `thinking_config.disabled` 里）；
 * - **toggle 形态**：`enabled` 存在但没有 `efforts`——只有开/关，没有档位，
 *   梯子为空而 `thinkingDisableable` 照 `disabled` 是否存在决定。
 *
 * 认不出的档位名被丢弃而不是猜：上游加了一个我们没命名过的档位时，
 * 猜一个近似的会让用户选到模型可能拒绝的值。
 */
export declare function readQoderThinkingConfig(record: QoderUpstreamModelRecord): {
    efforts: readonly QoderReasoningEffort[];
    thinkingDisableable: boolean;
    isReasoning: boolean;
};
/**
 * 一行能力 → 落盘快照的条目：**快照读取侧的反格式**。
 *
 * 写成一处而不是各写一遍，是因为写入侧（client.ts 的 refreshQoderModelCatalog）与
 * 读取侧（rehydrateQoderCatalogFromSnapshot）必须**互为反函数**。这两侧曾经对不上，
 * 后果是静默的：写入侧存的是上游原始形状（`display_name` / `context_config`），
 * 读取侧却拿 {@link parseQoderModelListing} 去解析它——那个解析器只认 `payload.chat`，
 * 于是**任何**快照都解析成空数组，被当作「没有可用的快照」丢掉。冷启动于是永远
 * 从兜底表起步，而磁盘上那份真实目录一次都没被读回来过。
 *
 * 形状与 {@link entryFromQoderRecord} 的输入完全对齐（`key` + `display_name` +
 * `context_config.token_count`），所以真实载荷与快照走的是同一个解析器，字段缺了
 * 也走同一套兜底。
 */
export declare function persistedQoderModelRecord(entry: QoderModelEntry): QoderUpstreamModelRecord;
/**
 * 解析**落盘快照**的 `models` 字段（`persistedQoderModelRecord` 写出去的那一组）。
 *
 * 单独一个函数而不是把 {@link parseQoderModelListing} 放宽成「也认得裸数组」：
 * 那个函数读的是上游应答（`{ chat: [...] }`）的契约，让它同时接受另一种形状，
 * 下一次有人改上游解析规则时就会顺手改坏快照的回读。两个形状，两个入口，一处口径。
 *
 * @returns 解析出的能力行；一个都解析不出时是空数组（调用方据此判「没有可用快照」）。
 */
export declare function parsePersistedQoderModelEntries(value: unknown, region: QoderRegion): QoderModelEntry[];
/**
 * 上游一个条目 → 一行能力。
 *
 * 每一个字段都按「端点说了就用，没说就走兜底」的顺序取值（计划 §4）：
 *
 * - 公开 id：`display_name` 去空白；上行 key：`key`。两者缺一不可——
 *   只有 id 没有 key 的条目发不出请求（`X-Model-Key` 是它的取值），跳过而不是猜。
 * - `enable === false` 的条目跳过：它明说自己不可用。
 * - 上下文窗口：`context_config` 最大 `token_count` → 区域兜底。
 * - 思考：`thinking_config` / `is_reasoning`；输入模态：`is_vl`。
 * - 输出上限：目录不报，取 {@link QODER_MAX_OUTPUT_TOKENS}。
 */
export declare function entryFromQoderRecord(record: QoderUpstreamModelRecord, region: QoderRegion): QoderModelEntry | null;
/**
 * 解析上游 `GET {base}/algo/api/v2/model/list?Encode=1` 的应答。
 *
 * 应答形状 `{ chat: [...] }`（逐字 pi-provider `updateQoderModelsCache` 的读取）。
 * 无 key / 无 display_name / 显式 `enable:false` 的条目被丢弃。
 *
 * @returns 能力行，顺序与上游一致；解析不出任何东西时是空数组。
 */
export declare function parseQoderModelListing(payload: unknown, region: QoderRegion): QoderModelEntry[];
/** 随包发布的全球区目录（能力兜底，登录后被运行时目录顶替）。 */
export declare const QODER_MODEL_CATALOG_GLOBAL: readonly QoderModelEntry[];
/** 随包发布的中国站目录。 */
export declare const QODER_MODEL_CATALOG_CN: readonly QoderModelEntry[];
/** 一个区域的随包兜底表。 */
export declare function bundledQoderCatalog(region: QoderRegion): readonly QoderModelEntry[];
/**
 * 首次安装默认勾选的模型。
 *
 * 本线路的三态里「没挑过」是 `null`（不过滤），不是一张 id 表，所以这里刻意是
 * 空数组、且**不再**参与设置装配——它只是历史常量，保留是为了不打断已有的导入面。
 */
export declare const DEFAULT_VISIBLE_MODEL_IDS: readonly string[];
/**
 * 未知模型的**未声明**行。
 *
 * 什么都不主张：`reasoningEfforts: []`（不发思考字段）、`supportsImages: false`
 * （不认图比乱认图安全）、窗口取区域兜底。未声明行**默认可见**：协议面是固定的
 * COSY 对话面，调它是合法的，未知的只是能力（与 step-code 同一决定，与 glm 相反）。
 */
export declare function undeclaredQoderModelEntry(id: string, options?: {
    region?: QoderRegion;
    upstreamKey?: string;
}): QoderModelEntry;
/**
 * 查一行模型能力；给定目录里没有时返回**未声明行**而不是 undefined。
 * 先按公开 id 精确匹配，再按上游 key 匹配（请求面拿的是 key），都不中才未声明。
 */
export declare function resolveQoderModel(id: string, catalog: readonly QoderModelEntry[], region?: QoderRegion): QoderModelEntry;
/** 该模型真实接受的思考档位；不在目录里时是空数组（即「不发任何思考控制字段」）。 */
export declare function qoderReasoningEfforts(id: string, catalog: readonly QoderModelEntry[]): readonly QoderReasoningEffort[];
/** 该模型的输出上限；不在目录里时取 {@link QODER_MAX_OUTPUT_TOKENS}。 */
export declare function maxOutputTokensFor(id: string, catalog: readonly QoderModelEntry[]): number;
/** 该模型的上下文窗口；不在目录里时取区域兜底。 */
export declare function defaultContextWindowFor(id: string, catalog: readonly QoderModelEntry[], region?: QoderRegion): number;
/** 目录里的全部公开 id。 */
export declare function listModelIds(catalog: readonly QoderModelEntry[]): string[];
/**
 * 把用户存下来的白名单收敛到「这个部署此刻真的有的模型」上。
 *
 * 为什么必须收敛：白名单是用户昨天在**昨天的目录**上勾的，而本线路的目录是登录后
 * 从上游实时发现的（随包表只是兜底）。上游下线一个模型、或用户换了一个区登录，
 * 残留的 id 就会一直留在设置里——它既让「已选 N / M」的分子大于目录条目数，
 * 也让卡片上出现一个勾着却根本不存在的行。
 *
 * 口径只有这一处：适配器的过滤（listModels）与状态面的勾选标记（getQoderStatus）
 * 都从这里读，避免两边各写一份「什么算可用」而慢慢漂移。
 *
 * @param stored - 存下来的选择：`null` = 不过滤（原样返回 null），否则是白名单。
 * @param available - 当前目录里真实存在的 id。
 * @returns `null`（不过滤）或收敛后的白名单；保持 `stored` 的顺序并去重。
 */
export declare function convergeQoderEnabledModelIds(stored: readonly string[] | null, available: readonly string[]): string[] | null;
/** 目录条目数，供 hub 概览显示「M 个模型可用」。 */
export declare function catalogSize(catalog: readonly QoderModelEntry[]): number;
/** {@link catalogSize} 的别名（与兄弟线路的调用形状一致）。 */
export declare const catalogTotal: typeof catalogSize;
/**
 * 从一行能力生成设置卡上的一句话描述（四个要素：思考形态 / 档位 / 输入模态 / 上下文窗口）。
 *
 * 由数据生成而不是逐行手写，是为了让文案**不可能与能力表漂移**（同 step-code 的
 * describeStepCodeModel，连理由都同源）。
 */
export declare function describeQoderModel(entry: QoderModelEntry, prefix?: string): string;
/** 用户设置对目录装配的两处覆盖。 */
export interface QoderCatalogOptionOverrides {
    /**
     * 用户勾选的模型 id，**三态**（与 token-store 的 `QoderModelSettings` 同源）：
     *
     * - `null` / 缺省 = 不过滤，目录里的每一行都勾上；
     * - `[]` = 用户明确全关，一个都不勾；
     * - 非空 = 白名单，只有列出的那些勾上。
     */
    enabledModelIds?: readonly string[] | null;
    /** 逐模型上下文窗口覆盖；null / 非正数表示用目录默认值。 */
    contextWindowOverrides?: Readonly<Record<string, number | null | undefined>>;
}
/**
 * 把目录装配成设置面的模型行。
 *
 * `hint` 在这里生成（而不是写死在表里），所以「文案与能力表一致」是结构保证的。
 * 未声明行**默认可见**（见 {@link undeclaredQoderModelEntry}）。
 */
export declare function catalogModelOptions(catalog: readonly QoderModelEntry[], overrides?: QoderCatalogOptionOverrides): QoderModelOption[];
//# sourceMappingURL=model-catalog.d.ts.map