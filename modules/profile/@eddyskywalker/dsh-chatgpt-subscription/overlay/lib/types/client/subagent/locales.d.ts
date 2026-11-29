/**
 * 「子智能体」设置卡片的文案与命名空间。
 *
 * ## 为什么这里另起一个命名空间
 *
 * 宿主自带的子智能体设置页有自己的 `settings.subagent` 命名空间，而本卡是
 * **替换**它（同 id、更低 priority 遮蔽），不是与它并存。文案表因此归本插件所有：
 * 键名沿用本插件其余线路的扁平驼峰（`hubTitle`、`settingsEnabledName` 那一套），
 * 不引入宿主的点号风格。
 *
 * ## 键集是契约
 *
 * `SubagentLocaleKey` 由中文表反推，英文表用 `Record<SubagentLocaleKey, string>`
 * 钉死——少一条键编译期就报，而不是等到界面上渲染出键名本身。
 */
/** 本卡片在 locale 服务里的命名空间。 */
export declare const NS_SUBAGENT: "dsh-subagent-settings";
/** 中文文案（键集的唯一定义处）。 */
export declare const zh: {
    readonly overridden: "已覆盖";
    readonly reset: "恢复默认";
    readonly readOnly: "本部署的设置为只读。";
    readonly unavailable: "该插件当前未加载，暂时无法配置。";
    readonly save: "保存";
    readonly saving: "保存中…";
    readonly saveFailed: "本部署没有接受这些值，已保留供你修改。";
    readonly discard: "放弃修改";
    readonly subagentTitle: "子智能体";
    readonly subagentDescription: "设置子智能体的递归层级、数量和模型。";
    readonly subagentLimitsTitle: "运行限制";
    readonly subagentMaxDepth: "最大递归深度";
    readonly subagentDepthHelpLabel: "最大递归深度说明";
    readonly subagentDepthHelp: "限制 Agent 创建子智能体的递归层级。";
    readonly subagentDepthZero: "禁用子智能体";
    readonly subagentDepthOne: "仅允许主 Agent 创建子智能体";
    readonly subagentDepthOverride: "如果某个工具单独设置了最大递归深度，以该工具的设置为准。";
    readonly subagentMaxActive: "子智能体并行数量上限";
    readonly subagentCapacityHelpLabel: "子智能体并行数量上限说明";
    readonly subagentCapacityHelp: "同一主 Agent 下，所有递归层级同时存活的子智能体总数，主 Agent 不计入。达到上限时，新的启动请求会被拒绝。";
    readonly subagentDepthInvalid: "请输入不小于 0 的整数。";
    readonly subagentCapacityInvalid: "请输入不小于 1 的整数。";
    readonly subagentModelSelectionTitle: "模型选择";
    readonly subagentModelSelectionToggle: "允许 Agent 为子智能体选择模型";
    readonly subagentModelSelectionChoose: "开启后，Agent 可以从下方授权模型中，为每个子智能体选择提供方、模型和推理强度。仅影响新会话。";
    readonly subagentModelSelectionAllowed: "Agent 可选择的模型";
    readonly subagentModelSelectionLoading: "正在加载模型…";
    readonly subagentModelSelectionLoadFailed: "无法加载模型。";
    readonly subagentModelSelectionRetry: "重试";
    readonly subagentModelSelectionPartial: "部分模型提供方暂时无法加载；已保存的选择仍可移除。";
    readonly subagentModelSelectionUnavailable: "当前不可用";
    readonly subagentModelSelectionUnavailableGroup: "已保存但当前不可用";
    readonly subagentModelSelectionEmpty: "当前没有模型提供方公布模型。";
    readonly subagentModelSelectionRequired: "保存前请至少选择一个模型。";
    readonly subagentModelSelectionOff: "关闭后，子智能体使用配置的默认模型或继承父 Agent 的模型；已选模型会保留。";
    readonly subagentMainModelLabel: "主代理模型配置栏";
    readonly subagentMainModelGlobalOption: "全局默认（未单独配置的主代理使用）";
    readonly subagentMainModelQuickSwitch: "快捷切换";
    readonly subagentChipGlobal: "全局默认 ({count})";
    readonly subagentTargetGlobalHint: "正在编辑全局默认子代理模型列表；未单独配置专属列表的主代理将使用此列表。";
    readonly subagentTargetOverrideStatus: "已为该主代理单独配置 {count} 个子代理模型";
    readonly subagentTargetForkOnlyOverrideStatus: "子代理模型列表跟随全局默认；已为该主代理单独配置同源分叉策略";
    readonly subagentTargetFollowGlobalStatus: "当前跟随全局默认列表（勾选或取消下方模型即可为该主代理创建专属列表）";
    readonly subagentResetToGlobal: "恢复跟随全局默认";
    readonly subagentOverrideBadge: "（已覆盖）";
    readonly subagentPreferencesLoadFailed: "无法读取已保存的子代理模型偏好；保存时将以当前界面为准。";
    readonly subagentModelPerTargetRequired: "保存前请至少选择一个模型（或点击「恢复跟随全局默认」）。";
    readonly subagentForkTitle: "同源分叉";
    readonly subagentForkToggle: "允许同源分叉（subagent_fork 继承当前主代理模型）";
    readonly subagentForkHint: "开启后，subagent_fork 可直接继承当前主代理模型以复用会话上下文与前缀缓存，无需将该主模型加入下方冷启动可选列表；不影响冷启动 subagent 与团队派生。";
};
/** 本命名空间的字典键联合。 */
export type SubagentLocaleKey = keyof typeof zh;
/** 英文对照，键集与中文完全一致。 */
export declare const en: Record<SubagentLocaleKey, string>;
/** 与其余线路同形的字典包（四个内置语言 id 都指向那两份）。 */
export declare const dictionaries: {
    zh: {
        readonly overridden: "已覆盖";
        readonly reset: "恢复默认";
        readonly readOnly: "本部署的设置为只读。";
        readonly unavailable: "该插件当前未加载，暂时无法配置。";
        readonly save: "保存";
        readonly saving: "保存中…";
        readonly saveFailed: "本部署没有接受这些值，已保留供你修改。";
        readonly discard: "放弃修改";
        readonly subagentTitle: "子智能体";
        readonly subagentDescription: "设置子智能体的递归层级、数量和模型。";
        readonly subagentLimitsTitle: "运行限制";
        readonly subagentMaxDepth: "最大递归深度";
        readonly subagentDepthHelpLabel: "最大递归深度说明";
        readonly subagentDepthHelp: "限制 Agent 创建子智能体的递归层级。";
        readonly subagentDepthZero: "禁用子智能体";
        readonly subagentDepthOne: "仅允许主 Agent 创建子智能体";
        readonly subagentDepthOverride: "如果某个工具单独设置了最大递归深度，以该工具的设置为准。";
        readonly subagentMaxActive: "子智能体并行数量上限";
        readonly subagentCapacityHelpLabel: "子智能体并行数量上限说明";
        readonly subagentCapacityHelp: "同一主 Agent 下，所有递归层级同时存活的子智能体总数，主 Agent 不计入。达到上限时，新的启动请求会被拒绝。";
        readonly subagentDepthInvalid: "请输入不小于 0 的整数。";
        readonly subagentCapacityInvalid: "请输入不小于 1 的整数。";
        readonly subagentModelSelectionTitle: "模型选择";
        readonly subagentModelSelectionToggle: "允许 Agent 为子智能体选择模型";
        readonly subagentModelSelectionChoose: "开启后，Agent 可以从下方授权模型中，为每个子智能体选择提供方、模型和推理强度。仅影响新会话。";
        readonly subagentModelSelectionAllowed: "Agent 可选择的模型";
        readonly subagentModelSelectionLoading: "正在加载模型…";
        readonly subagentModelSelectionLoadFailed: "无法加载模型。";
        readonly subagentModelSelectionRetry: "重试";
        readonly subagentModelSelectionPartial: "部分模型提供方暂时无法加载；已保存的选择仍可移除。";
        readonly subagentModelSelectionUnavailable: "当前不可用";
        readonly subagentModelSelectionUnavailableGroup: "已保存但当前不可用";
        readonly subagentModelSelectionEmpty: "当前没有模型提供方公布模型。";
        readonly subagentModelSelectionRequired: "保存前请至少选择一个模型。";
        readonly subagentModelSelectionOff: "关闭后，子智能体使用配置的默认模型或继承父 Agent 的模型；已选模型会保留。";
        readonly subagentMainModelLabel: "主代理模型配置栏";
        readonly subagentMainModelGlobalOption: "全局默认（未单独配置的主代理使用）";
        readonly subagentMainModelQuickSwitch: "快捷切换";
        readonly subagentChipGlobal: "全局默认 ({count})";
        readonly subagentTargetGlobalHint: "正在编辑全局默认子代理模型列表；未单独配置专属列表的主代理将使用此列表。";
        readonly subagentTargetOverrideStatus: "已为该主代理单独配置 {count} 个子代理模型";
        readonly subagentTargetForkOnlyOverrideStatus: "子代理模型列表跟随全局默认；已为该主代理单独配置同源分叉策略";
        readonly subagentTargetFollowGlobalStatus: "当前跟随全局默认列表（勾选或取消下方模型即可为该主代理创建专属列表）";
        readonly subagentResetToGlobal: "恢复跟随全局默认";
        readonly subagentOverrideBadge: "（已覆盖）";
        readonly subagentPreferencesLoadFailed: "无法读取已保存的子代理模型偏好；保存时将以当前界面为准。";
        readonly subagentModelPerTargetRequired: "保存前请至少选择一个模型（或点击「恢复跟随全局默认」）。";
        readonly subagentForkTitle: "同源分叉";
        readonly subagentForkToggle: "允许同源分叉（subagent_fork 继承当前主代理模型）";
        readonly subagentForkHint: "开启后，subagent_fork 可直接继承当前主代理模型以复用会话上下文与前缀缓存，无需将该主模型加入下方冷启动可选列表；不影响冷启动 subagent 与团队派生。";
    };
    'zh-CN': {
        readonly overridden: "已覆盖";
        readonly reset: "恢复默认";
        readonly readOnly: "本部署的设置为只读。";
        readonly unavailable: "该插件当前未加载，暂时无法配置。";
        readonly save: "保存";
        readonly saving: "保存中…";
        readonly saveFailed: "本部署没有接受这些值，已保留供你修改。";
        readonly discard: "放弃修改";
        readonly subagentTitle: "子智能体";
        readonly subagentDescription: "设置子智能体的递归层级、数量和模型。";
        readonly subagentLimitsTitle: "运行限制";
        readonly subagentMaxDepth: "最大递归深度";
        readonly subagentDepthHelpLabel: "最大递归深度说明";
        readonly subagentDepthHelp: "限制 Agent 创建子智能体的递归层级。";
        readonly subagentDepthZero: "禁用子智能体";
        readonly subagentDepthOne: "仅允许主 Agent 创建子智能体";
        readonly subagentDepthOverride: "如果某个工具单独设置了最大递归深度，以该工具的设置为准。";
        readonly subagentMaxActive: "子智能体并行数量上限";
        readonly subagentCapacityHelpLabel: "子智能体并行数量上限说明";
        readonly subagentCapacityHelp: "同一主 Agent 下，所有递归层级同时存活的子智能体总数，主 Agent 不计入。达到上限时，新的启动请求会被拒绝。";
        readonly subagentDepthInvalid: "请输入不小于 0 的整数。";
        readonly subagentCapacityInvalid: "请输入不小于 1 的整数。";
        readonly subagentModelSelectionTitle: "模型选择";
        readonly subagentModelSelectionToggle: "允许 Agent 为子智能体选择模型";
        readonly subagentModelSelectionChoose: "开启后，Agent 可以从下方授权模型中，为每个子智能体选择提供方、模型和推理强度。仅影响新会话。";
        readonly subagentModelSelectionAllowed: "Agent 可选择的模型";
        readonly subagentModelSelectionLoading: "正在加载模型…";
        readonly subagentModelSelectionLoadFailed: "无法加载模型。";
        readonly subagentModelSelectionRetry: "重试";
        readonly subagentModelSelectionPartial: "部分模型提供方暂时无法加载；已保存的选择仍可移除。";
        readonly subagentModelSelectionUnavailable: "当前不可用";
        readonly subagentModelSelectionUnavailableGroup: "已保存但当前不可用";
        readonly subagentModelSelectionEmpty: "当前没有模型提供方公布模型。";
        readonly subagentModelSelectionRequired: "保存前请至少选择一个模型。";
        readonly subagentModelSelectionOff: "关闭后，子智能体使用配置的默认模型或继承父 Agent 的模型；已选模型会保留。";
        readonly subagentMainModelLabel: "主代理模型配置栏";
        readonly subagentMainModelGlobalOption: "全局默认（未单独配置的主代理使用）";
        readonly subagentMainModelQuickSwitch: "快捷切换";
        readonly subagentChipGlobal: "全局默认 ({count})";
        readonly subagentTargetGlobalHint: "正在编辑全局默认子代理模型列表；未单独配置专属列表的主代理将使用此列表。";
        readonly subagentTargetOverrideStatus: "已为该主代理单独配置 {count} 个子代理模型";
        readonly subagentTargetForkOnlyOverrideStatus: "子代理模型列表跟随全局默认；已为该主代理单独配置同源分叉策略";
        readonly subagentTargetFollowGlobalStatus: "当前跟随全局默认列表（勾选或取消下方模型即可为该主代理创建专属列表）";
        readonly subagentResetToGlobal: "恢复跟随全局默认";
        readonly subagentOverrideBadge: "（已覆盖）";
        readonly subagentPreferencesLoadFailed: "无法读取已保存的子代理模型偏好；保存时将以当前界面为准。";
        readonly subagentModelPerTargetRequired: "保存前请至少选择一个模型（或点击「恢复跟随全局默认」）。";
        readonly subagentForkTitle: "同源分叉";
        readonly subagentForkToggle: "允许同源分叉（subagent_fork 继承当前主代理模型）";
        readonly subagentForkHint: "开启后，subagent_fork 可直接继承当前主代理模型以复用会话上下文与前缀缓存，无需将该主模型加入下方冷启动可选列表；不影响冷启动 subagent 与团队派生。";
    };
    en: Record<"save" | "unavailable" | "reset" | "saving" | "overridden" | "readOnly" | "saveFailed" | "discard" | "subagentTitle" | "subagentDescription" | "subagentLimitsTitle" | "subagentMaxDepth" | "subagentDepthHelpLabel" | "subagentDepthHelp" | "subagentDepthZero" | "subagentDepthOne" | "subagentDepthOverride" | "subagentMaxActive" | "subagentCapacityHelpLabel" | "subagentCapacityHelp" | "subagentDepthInvalid" | "subagentCapacityInvalid" | "subagentModelSelectionTitle" | "subagentModelSelectionToggle" | "subagentModelSelectionChoose" | "subagentModelSelectionAllowed" | "subagentModelSelectionLoading" | "subagentModelSelectionLoadFailed" | "subagentModelSelectionRetry" | "subagentModelSelectionPartial" | "subagentModelSelectionUnavailable" | "subagentModelSelectionUnavailableGroup" | "subagentModelSelectionEmpty" | "subagentModelSelectionRequired" | "subagentModelSelectionOff" | "subagentMainModelLabel" | "subagentMainModelGlobalOption" | "subagentMainModelQuickSwitch" | "subagentChipGlobal" | "subagentTargetGlobalHint" | "subagentTargetOverrideStatus" | "subagentTargetForkOnlyOverrideStatus" | "subagentTargetFollowGlobalStatus" | "subagentResetToGlobal" | "subagentOverrideBadge" | "subagentPreferencesLoadFailed" | "subagentModelPerTargetRequired" | "subagentForkTitle" | "subagentForkToggle" | "subagentForkHint", string>;
    'en-US': Record<"save" | "unavailable" | "reset" | "saving" | "overridden" | "readOnly" | "saveFailed" | "discard" | "subagentTitle" | "subagentDescription" | "subagentLimitsTitle" | "subagentMaxDepth" | "subagentDepthHelpLabel" | "subagentDepthHelp" | "subagentDepthZero" | "subagentDepthOne" | "subagentDepthOverride" | "subagentMaxActive" | "subagentCapacityHelpLabel" | "subagentCapacityHelp" | "subagentDepthInvalid" | "subagentCapacityInvalid" | "subagentModelSelectionTitle" | "subagentModelSelectionToggle" | "subagentModelSelectionChoose" | "subagentModelSelectionAllowed" | "subagentModelSelectionLoading" | "subagentModelSelectionLoadFailed" | "subagentModelSelectionRetry" | "subagentModelSelectionPartial" | "subagentModelSelectionUnavailable" | "subagentModelSelectionUnavailableGroup" | "subagentModelSelectionEmpty" | "subagentModelSelectionRequired" | "subagentModelSelectionOff" | "subagentMainModelLabel" | "subagentMainModelGlobalOption" | "subagentMainModelQuickSwitch" | "subagentChipGlobal" | "subagentTargetGlobalHint" | "subagentTargetOverrideStatus" | "subagentTargetForkOnlyOverrideStatus" | "subagentTargetFollowGlobalStatus" | "subagentResetToGlobal" | "subagentOverrideBadge" | "subagentPreferencesLoadFailed" | "subagentModelPerTargetRequired" | "subagentForkTitle" | "subagentForkToggle" | "subagentForkHint", string>;
};
//# sourceMappingURL=locales.d.ts.map