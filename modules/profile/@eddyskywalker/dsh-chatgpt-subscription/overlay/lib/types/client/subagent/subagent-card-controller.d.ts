/**
 * 「子智能体」设置卡片的**状态与动作**。
 *
 * ## 这张卡替换了宿主的同名卡
 *
 * 宿主自带 `@deepseek-ai/dsh-client-ui-settings-subagent` 在 `plugins.item` 上以
 * `id: 'subagent'`、默认 priority 注册。本插件以同一个 id、`priority: -10` 再注册
 * 一次——槽位的遮蔽规则是「同一个 cell 上 priority 最低的那一条渲染」，于是打开
 * 「插件 → 子智能体」看到的是这张卡，而不是两张并排。
 *
 * ## 三份存储，一次保存
 *
 * | 来源 | 内容 | 通道 |
 * | --- | --- | --- |
 * | `subagent` 命名空间 | `maxDepth` / `maxActiveSubagents` | `ctx.configForms` |
 * | `subagent-model-selection-settings` 命名空间 | `enabled` / `allowedModels` | `ctx.configForms` |
 * | 本插件偏好文档 | 全局默认列表 + 每个主代理模型的专属列表 | `POST /preferences/update` |
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/subagent/subagent-card-controller
 */
import type { SnapshotStore } from '../store.ts';
/** 宿主侧「运行限制」的命名空间。 */
export declare const SUBAGENT_LIMITS_NS = "subagent";
/** 宿主侧「模型选择」的命名空间。 */
export declare const SUBAGENT_MODEL_SELECTION_NS = "subagent-model-selection-settings";
/** 主代理模型下拉里代表「全局默认」的取值。 */
export declare const GLOBAL_TARGET = "default";
/** 一条精确的 provider/model 路由。 */
export interface SubagentModelRoute {
    provider: string;
    model: string;
}
/** 一条路由 + 目录里的显示名 + 当前勾选态。 */
export interface SubagentModelCandidate extends SubagentModelRoute {
    /** 不透明标识，调用方只用于查找，绝不解析。 */
    key: string;
    /** 适配器给出的提供方显示名。 */
    providerName: string;
    /** 适配器给出的模型显示名。 */
    modelName: string;
    /** 当前目录是否还在公布这条路由。 */
    available: boolean;
    /** 当前草稿是否勾选这条路由。 */
    selected: boolean;
}
/** 主代理模型下拉里的一个提供方分组。 */
export interface SubagentMainModelGroup {
    provider: string;
    providerName: string;
    models: Array<{
        key: string;
        model: string;
        modelName: string;
        overridden: boolean;
    }>;
}
/** 一个数字限制字段的展示态。 */
export interface SubagentLimitField {
    /** 输入框里应当显示的文本（草稿优先）。 */
    value: string;
    /** 宿主基础层（未覆盖时回落到这里）。 */
    base: string;
    /** 用户层是否已经覆盖了这一项。 */
    overridden: boolean;
    /** 当前文本是否是合法取值。 */
    invalid: boolean;
}
/** 卡片渲染所需的全部状态。 */
export interface SubagentSettingsState {
    /** 宿主是否服务这两个命名空间（至少一个）。 */
    available: boolean;
    /** 宿主文档是否接受写入。 */
    writable: boolean;
    /** 是否有未保存的改动。 */
    dirty: boolean;
    /** 当前草稿是否不合法（保存按钮据此禁用）。 */
    invalid: boolean;
    /** 是否正在保存。 */
    saving: boolean;
    /** 上一次保存是否失败。 */
    failed: boolean;
    /** 最大递归深度。 */
    maxDepth: SubagentLimitField;
    /** 并行数量上限。 */
    maxActiveSubagents: SubagentLimitField;
    /** 模型选择总开关。 */
    enabled: boolean;
    /** 当前正在编辑的目标：`default` 或 `<provider>/<model>`。 */
    activeTarget: string;
    /** 全局默认列表的条数。 */
    defaultCount: number;
    /** 每个主代理模型的专属列表（只含非空项）。 */
    overridesByMainModel: Readonly<Record<string, readonly SubagentModelRoute[]>>;
    /** 目录里公布的主代理模型分组。 */
    mainModelGroups: readonly SubagentMainModelGroup[];
    /** 已保存但目录当前不公布的主代理模型键。 */
    orphanMainModels: readonly string[];
    /** 模型目录请求状态。 */
    catalogStatus: 'idle' | 'loading' | 'ready' | 'error';
    /** 是否有部分提供方加载失败。 */
    catalogPartial: boolean;
    /** 当前目标的候选行（勾选态已按目标解析）。 */
    candidates: readonly SubagentModelCandidate[];
    /** 当前目标是否已有专属列表。 */
    activeTargetOverridden: boolean;
    /** 当前目标生效的条数。 */
    activeTargetCount: number;
    /** 全局默认是否允许同源分叉。 */
    defaultAllowParentFork: boolean;
    /** 按主代理模型单独覆盖的同源分叉策略。 */
    forkOverridesByMainModel: Readonly<Record<string, boolean>>;
    /** 当前目标生效的同源分叉开关态。 */
    activeTargetAllowParentFork: boolean;
    /** 当前目标是否已单独覆盖同源分叉策略。 */
    activeTargetForkOverridden: boolean;
    /** 偏好文档读取状态。 */
    preferencesStatus: 'idle' | 'loading' | 'ready' | 'error';
}
/** 注入给卡片的动作面。 */
export interface SubagentSettingsActions {
    editLimit: (field: 'maxDepth' | 'maxActiveSubagents', text: string) => void;
    resetLimit: (field: 'maxDepth' | 'maxActiveSubagents') => void;
    toggleEnabled: () => void;
    toggleModel: (key: string) => void;
    toggleAllowParentFork: () => void;
    setActiveTarget: (target: string) => void;
    resetActiveTarget: () => void;
    resetActiveTargetFork: () => void;
    retryCatalog: () => void;
    save: () => void;
    discard: () => void;
}
/** 注入给卡片的座位：快照 + 动作。 */
export interface SubagentSettingsInjected extends SubagentSettingsActions {
    store: SnapshotStore<SubagentSettingsState>;
}
/** 目录里的一个提供方分组（归一化后统一带 provider + providerName，也兼容 id + name）。 */
export interface SubagentCatalogGroup {
    provider: string;
    providerName: string;
    models: Array<{
        id: string;
        name: string;
    }>;
}
/** 偏好文档里与子代理模型有关的四项。 */
export interface SubagentModelPreferences {
    subagentDefaultModels?: SubagentModelRoute[];
    subagentModelsByMainModel?: Record<string, SubagentModelRoute[] | null>;
    subagentDefaultAllowParentFork?: boolean;
    subagentAllowParentForkByMainModel?: Record<string, boolean | null>;
}
/** 一条 configForm 变更指令。 */
export type SubagentFormOp = {
    op: 'set';
    path: readonly string[];
    value: unknown;
} | {
    op: 'unset';
    path: readonly string[];
};
/**
 * 鸭子类型的设置表单面。
 */
export interface SubagentFormScope<T> {
    getSnapshot(): {
        status: 'loading' | 'ready' | 'unavailable';
        value: T | undefined;
        base: unknown;
        user: unknown;
        revision: number | undefined;
        writable: boolean;
    };
    subscribe(listener: () => void): () => void;
    mutate?(ops: ReadonlyArray<SubagentFormOp>, expectedRevision?: number): Promise<boolean>;
    set?(field: string, value: unknown): Promise<boolean>;
}
/** 表单服务面（`ctx.configForms`）。 */
export interface SubagentConfigForms {
    get<T>(entryId: string): SubagentFormScope<T>;
    whileServed?(namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void): () => void;
}
/** 宿主 `subagent` 命名空间的取值。 */
export interface SubagentLimitsSettings {
    maxDepth?: number;
    maxActiveSubagents?: number;
}
/** 宿主 `subagent-model-selection-settings` 命名空间的取值。 */
export interface SubagentModelSelectionSettings {
    enabled?: boolean;
    allowedModels?: SubagentModelRoute[];
}
/** 控制器的外部依赖：全部可注入，因此测试不需要真宿主。 */
export interface SubagentSettingsControllerOptions {
    /** 运行限制表单。 */
    limits?: SubagentFormScope<SubagentLimitsSettings>;
    /** 模型选择表单。 */
    modelSelection?: SubagentFormScope<SubagentModelSelectionSettings>;
    /** 读取模型目录。 */
    loadCatalog?: () => Promise<{
        ok: boolean;
        groups: readonly SubagentCatalogGroup[];
        partial?: boolean;
    }>;
    /** 读取本插件的偏好。 */
    loadPreferences?: () => Promise<SubagentModelPreferences | undefined>;
    /** 写入本插件的偏好。 */
    savePreferences?: (patch: SubagentModelPreferences) => Promise<void>;
}
/** 一条路由的不透明键。 */
export declare function routeKey(route: SubagentModelRoute): string;
/**
 * 把 `<provider>/<model>` 拆回一条路由。
 *
 * provider id 与 model id 都可能含 `/`（例如 `openrouter/anthropic/claude`），
 * 所以只按**第一个**斜杠拆；这与 `list_subagent_models` 的输出约定一致。
 * @param key - 目标键。
 * @returns 路由，或 undefined（不是路由形态）。
 */
export declare function parseRouteKey(key: string): SubagentModelRoute | undefined;
/**
 * 归一化模型目录分组：兼容宿主的 `{ id, name, models }` 与测试替身的 `{ provider, providerName, models }`。
 */
export declare function normalizeCatalogGroups(rawGroups: readonly unknown[]): SubagentCatalogGroup[];
/**
 * 读本插件偏好里的子代理模型配置。
 * @returns 偏好切片；读取失败时 undefined（卡片照常可用，只是从空列表起步）。
 */
export declare function readSubagentPreferences(): Promise<SubagentModelPreferences | undefined>;
/**
 * 写本插件偏好里的子代理模型两项。
 * @param patch - 要写入的两项。
 */
export declare function writeSubagentPreferences(patch: SubagentModelPreferences): Promise<void>;
/**
 * 读宿主模型目录。
 *
 * `remote.session.modelCatalog()` 返回 `{ ok: true, value: { groups: ModelProviderGroup[], failures } }`，
 * 其中每个 `group` 是 `{ id: string, name: string, models: Array<{ id: string, name: string }> }`。
 * @param ctx - 浏览器根上下文（只用 `get`）。
 * @returns 分组，或失败。
 */
export declare function readSubagentCatalog(ctx?: {
    get?(name: string): unknown;
}): Promise<{
    ok: boolean;
    groups: SubagentCatalogGroup[];
    partial?: boolean;
}>;
/**
 * 子智能体设置卡片的状态机。
 */
export declare class SubagentSettingsController {
    private readonly limits;
    private readonly modelSelection;
    private readonly loadCatalog;
    private readonly loadPreferences;
    private readonly savePreferences;
    private readonly store;
    private readonly unsubscribes;
    private preferences;
    private preferencesStatus;
    private catalogGroups;
    private catalogPartial;
    private catalogStatus;
    private draftDepth;
    private draftDepthCleared;
    private draftActive;
    private draftActiveCleared;
    private draftEnabled;
    private draftDefault;
    private draftOverrides;
    private draftDefaultFork;
    private draftForkOverrides;
    private draftRevision;
    private activeTarget;
    private saving;
    private failed;
    private disposed;
    private catalogGeneration;
    private saveGeneration;
    /**
     * @param options - 表单通道与三条外部依赖；全部可省，省略时卡片是只读的。
     */
    constructor(options?: SubagentSettingsControllerOptions);
    /** 停掉订阅与迟到的保存/目录答复。 */
    dispose(): void;
    /** 刷新模型目录（当适配器或设置文档在其他位置变更时调用）。 */
    refreshCatalog(): void;
    /** 重连后重置连接态与目录。 */
    resetConnection(): void;
    /**
     * 组装注入给渲染器的座位。
     * @returns 快照与全部动作。
     */
    inject(): SubagentSettingsInjected;
    /** 首屏：并行读偏好与目录。 */
    private hydrate;
    /** 拉一次目录（`refreshCatalog` 与「重试」共用）。 */
    private loadCatalogOnce;
    private currentEnabled;
    /**
     * 全局默认列表。
     *
     * 向后兼容种子：偏好文档里还没有这份列表（老版本、或从未保存过）时，把宿主
     * `allowedModels` 当作初始默认。
     */
    private currentDefault;
    /** 每个主代理模型的专属列表（丢弃空数组与非法项）。 */
    private currentOverrides;
    private currentDefaultFork;
    private currentForkOverrides;
    private enabled;
    private defaultRoutes;
    private overrides;
    private defaultAllowParentFork;
    private forkOverrides;
    private activeAllowParentFork;
    /** 当前目标生效的列表（专属列表优先，否则回落到全局默认）。 */
    private activeRoutes;
    private ensureDraft;
    private clearDraft;
    private editLimit;
    private resetLimit;
    private toggleEnabled;
    /**
     * 切换一条路由在当前目标下的勾选态。
     */
    private toggleModel;
    private setActiveTarget;
    /** 切换当前目标的同源分叉（`subagent_fork`）开关。 */
    private toggleAllowParentFork;
    /** 让当前主代理的同源分叉策略单独恢复「跟随全局默认」。 */
    private resetActiveTargetFork;
    /** 让当前目标恢复「跟随全局默认」：删掉它的专属列表与专属同源分叉覆盖。 */
    private resetActiveTarget;
    private discard;
    /** 当前目标的候选行：目录 ∪ 已保存 ∪ 草稿里出现的每一条。 */
    private candidates;
    /** 主代理模型下拉的分组（目录分组 + 已保存但不可用的孤儿）。 */
    private mainModelGroups;
    /** 已保存但目录不公布的主代理模型键（下拉里单列一组）。 */
    private orphanMainModels;
    /**
     * 一次保存三份存储。
     */
    private save;
    private limitField;
    private projection;
    private publish;
}
//# sourceMappingURL=subagent-card-controller.d.ts.map