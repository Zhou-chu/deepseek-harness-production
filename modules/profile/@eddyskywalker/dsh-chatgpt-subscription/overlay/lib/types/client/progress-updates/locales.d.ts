/**
 * 「进展更新」在 locale 服务里的命名空间。
 *
 * 跟着本插件其余线路的命名习惯走（`dsh-kimi-code`、`dsh-step-code`、`dsh-ollama`
 * ……都是「dsh-<线路>」）：新线路并入本插件的字典体系，而不是另开一个与包名无关
 * 的命名空间。
 */
export declare const NS_PROGRESS_UPDATES: "dsh-progress-updates";
/**
 * 中文文案。
 *
 * 键名沿用本插件其余字典的扁平驼峰（`hubTitle`、`imageToolRunning` 那一套），
 * 不另起一套点号命名——同一份 index.tsx 里两种命名风格会让「这条键属于哪张表」
 * 变成要靠记忆的事。
 */
export declare const zh: {
    /** 设置页导航里的那一格，也是侧栏页签的标题。 */
    readonly navTitle: "进展更新";
    readonly progressTitle: "进展更新";
    /** 右侧栏 guide 卡片标题下的一行说明。 */
    readonly progressGuideNote: "agent 汇报的每一步进展，都收在这里";
    readonly markdownCopy: "复制";
    readonly markdownCopied: "已复制";
    readonly markdownFootnotes: "脚注";
    readonly progressLatest: "最新";
    readonly progressCount: "共 {n} 条";
    readonly progressExpand: "展开这条进展";
    readonly progressCollapse: "收起这条进展";
    readonly progressEmptyTitle: "还没有进展更新";
    readonly progressEmptyHint: "agent 开始多步任务后，会在这里汇报它进行到哪一步。";
    readonly rowPending: "进展更新";
    readonly rowRunning: "进行中";
    readonly rowDone: "已汇报";
    readonly rowError: "未发出";
    readonly rowExpand: "展开这条进展的详情";
    readonly rowCollapse: "收起这条进展的详情";
    readonly settingsHint: "进展更新会让 agent 在多步任务中主动汇报进度。打开面板可以看它到目前为止的全部汇报。";
    readonly settingsOpen: "打开进展面板";
    readonly settingsEnabledName: "进展更新";
    readonly settingsEnabledNote: "让 agent 在对话中发布进展更新；本插件的所有线路都可用";
    readonly settingsCacheWarmupName: "缓存预热";
    readonly settingsCacheWarmupNote: "按线路配置：投影大型日志结果，原文可通过 ref 按需补读；只影响之后的新结果";
    readonly settingsRetrievalName: "检索结果投影";
    readonly settingsRetrievalNote: "按线路配置：导航任务中投影文件、网页与搜索，编辑审查保留原文；只影响之后的新结果";
    readonly settingsCacheWaitWarmupName: "等待缓存续热";
    readonly settingsCacheWaitWarmupNote: "等待子代理期间按缓存 TTL 轻量续热；默认用于 Kimi，其他线路需明确 TTL 并显式启用";
    readonly settingsCacheAffinityName: "账号缓存亲和";
    readonly settingsCacheAffinityNote: "多账号轮换时优先选前缀仍热的账号，低额度时让位；默认用于 Kimi，其他线路需证明账号级缓存并显式启用";
    readonly settingsPlanModePipelineName: "计划模式管线";
    readonly settingsPlanModePipelineNote: "澄清访谈收敛后自动进入计划模式出计划，再交审批（仅调度模式生效）；关闭后该模式会请用户手动输入 /plan";
    readonly settingsDispatchExecutionGuardName: "调度执行守卫";
    readonly settingsDispatchExecutionGuardNote: "执行期拦截子代理越权调用主控工具及等待子代理时的纯 sleep 空等；不改工具声明面，零损耗保护 Kimi 缓存";
    readonly settingsToolRunawayGuardName: "工具失控治理";
    readonly settingsToolRunawayGuardNote: "同一工具与参数连续重复时分级提醒；Kimi 保留第 12 次强停，其他线路只提醒";
    readonly settingsMediaToolsName: "媒体工具";
    readonly settingsMediaToolsNote: "统一注册 Codex 生图、Kimi 视频挂载与 MiniMax 视频工具；重载插件或重启后生效，Kimi 既有会话在工具表变化后会重建一次前缀缓存";
    readonly settingsTeamPolicyCacheGuardName: "智能体团队策略段";
    readonly settingsTeamPolicyCacheGuardNote: "把内置 Agent Teams 的策略段从系统提示词摘掉，改为开启团队协作时以尾部消息投递一次；会话中途切开关不再刷掉整段前缀缓存（默认开启）";
    readonly settingsThresholdName: "催促阈值";
    readonly settingsThresholdNote: "连续这么多轮没有进展时，提醒 agent 汇报一次";
    readonly settingsLanguageName: "输出语言";
    readonly settingsLanguageNote: "进展更新的标题与正文用哪种语言写";
    readonly settingsLanguageAuto: "自动（跟随对话）";
    readonly settingsLanguageZh: "中文";
    readonly settingsLanguageEn: "English";
    readonly settingsLanguageRu: "Русский";
    readonly settingsPanelName: "进展面板";
    readonly settingsPanelNote: "在右侧栏查看本次会话的全部进展";
    readonly settingsUnavailable: "这项设置当前不可修改（宿主没有开放配置表单）";
    readonly settingsSaveFailed: "保存失败，请稍后再试";
};
/** 英文对照，键集与 zh 完全一致。 */
export declare const en: Record<ProgressUpdatesLocaleKey, string>;
/** 与其余线路同形的字典包（四个内置语言 id 都指向那两份）。 */
export declare const dictionaries: {
    zh: {
        /** 设置页导航里的那一格，也是侧栏页签的标题。 */
        readonly navTitle: "进展更新";
        readonly progressTitle: "进展更新";
        /** 右侧栏 guide 卡片标题下的一行说明。 */
        readonly progressGuideNote: "agent 汇报的每一步进展，都收在这里";
        readonly markdownCopy: "复制";
        readonly markdownCopied: "已复制";
        readonly markdownFootnotes: "脚注";
        readonly progressLatest: "最新";
        readonly progressCount: "共 {n} 条";
        readonly progressExpand: "展开这条进展";
        readonly progressCollapse: "收起这条进展";
        readonly progressEmptyTitle: "还没有进展更新";
        readonly progressEmptyHint: "agent 开始多步任务后，会在这里汇报它进行到哪一步。";
        readonly rowPending: "进展更新";
        readonly rowRunning: "进行中";
        readonly rowDone: "已汇报";
        readonly rowError: "未发出";
        readonly rowExpand: "展开这条进展的详情";
        readonly rowCollapse: "收起这条进展的详情";
        readonly settingsHint: "进展更新会让 agent 在多步任务中主动汇报进度。打开面板可以看它到目前为止的全部汇报。";
        readonly settingsOpen: "打开进展面板";
        readonly settingsEnabledName: "进展更新";
        readonly settingsEnabledNote: "让 agent 在对话中发布进展更新；本插件的所有线路都可用";
        readonly settingsCacheWarmupName: "缓存预热";
        readonly settingsCacheWarmupNote: "按线路配置：投影大型日志结果，原文可通过 ref 按需补读；只影响之后的新结果";
        readonly settingsRetrievalName: "检索结果投影";
        readonly settingsRetrievalNote: "按线路配置：导航任务中投影文件、网页与搜索，编辑审查保留原文；只影响之后的新结果";
        readonly settingsCacheWaitWarmupName: "等待缓存续热";
        readonly settingsCacheWaitWarmupNote: "等待子代理期间按缓存 TTL 轻量续热；默认用于 Kimi，其他线路需明确 TTL 并显式启用";
        readonly settingsCacheAffinityName: "账号缓存亲和";
        readonly settingsCacheAffinityNote: "多账号轮换时优先选前缀仍热的账号，低额度时让位；默认用于 Kimi，其他线路需证明账号级缓存并显式启用";
        readonly settingsPlanModePipelineName: "计划模式管线";
        readonly settingsPlanModePipelineNote: "澄清访谈收敛后自动进入计划模式出计划，再交审批（仅调度模式生效）；关闭后该模式会请用户手动输入 /plan";
        readonly settingsDispatchExecutionGuardName: "调度执行守卫";
        readonly settingsDispatchExecutionGuardNote: "执行期拦截子代理越权调用主控工具及等待子代理时的纯 sleep 空等；不改工具声明面，零损耗保护 Kimi 缓存";
        readonly settingsToolRunawayGuardName: "工具失控治理";
        readonly settingsToolRunawayGuardNote: "同一工具与参数连续重复时分级提醒；Kimi 保留第 12 次强停，其他线路只提醒";
        readonly settingsMediaToolsName: "媒体工具";
        readonly settingsMediaToolsNote: "统一注册 Codex 生图、Kimi 视频挂载与 MiniMax 视频工具；重载插件或重启后生效，Kimi 既有会话在工具表变化后会重建一次前缀缓存";
        readonly settingsTeamPolicyCacheGuardName: "智能体团队策略段";
        readonly settingsTeamPolicyCacheGuardNote: "把内置 Agent Teams 的策略段从系统提示词摘掉，改为开启团队协作时以尾部消息投递一次；会话中途切开关不再刷掉整段前缀缓存（默认开启）";
        readonly settingsThresholdName: "催促阈值";
        readonly settingsThresholdNote: "连续这么多轮没有进展时，提醒 agent 汇报一次";
        readonly settingsLanguageName: "输出语言";
        readonly settingsLanguageNote: "进展更新的标题与正文用哪种语言写";
        readonly settingsLanguageAuto: "自动（跟随对话）";
        readonly settingsLanguageZh: "中文";
        readonly settingsLanguageEn: "English";
        readonly settingsLanguageRu: "Русский";
        readonly settingsPanelName: "进展面板";
        readonly settingsPanelNote: "在右侧栏查看本次会话的全部进展";
        readonly settingsUnavailable: "这项设置当前不可修改（宿主没有开放配置表单）";
        readonly settingsSaveFailed: "保存失败，请稍后再试";
    };
    'zh-CN': {
        /** 设置页导航里的那一格，也是侧栏页签的标题。 */
        readonly navTitle: "进展更新";
        readonly progressTitle: "进展更新";
        /** 右侧栏 guide 卡片标题下的一行说明。 */
        readonly progressGuideNote: "agent 汇报的每一步进展，都收在这里";
        readonly markdownCopy: "复制";
        readonly markdownCopied: "已复制";
        readonly markdownFootnotes: "脚注";
        readonly progressLatest: "最新";
        readonly progressCount: "共 {n} 条";
        readonly progressExpand: "展开这条进展";
        readonly progressCollapse: "收起这条进展";
        readonly progressEmptyTitle: "还没有进展更新";
        readonly progressEmptyHint: "agent 开始多步任务后，会在这里汇报它进行到哪一步。";
        readonly rowPending: "进展更新";
        readonly rowRunning: "进行中";
        readonly rowDone: "已汇报";
        readonly rowError: "未发出";
        readonly rowExpand: "展开这条进展的详情";
        readonly rowCollapse: "收起这条进展的详情";
        readonly settingsHint: "进展更新会让 agent 在多步任务中主动汇报进度。打开面板可以看它到目前为止的全部汇报。";
        readonly settingsOpen: "打开进展面板";
        readonly settingsEnabledName: "进展更新";
        readonly settingsEnabledNote: "让 agent 在对话中发布进展更新；本插件的所有线路都可用";
        readonly settingsCacheWarmupName: "缓存预热";
        readonly settingsCacheWarmupNote: "按线路配置：投影大型日志结果，原文可通过 ref 按需补读；只影响之后的新结果";
        readonly settingsRetrievalName: "检索结果投影";
        readonly settingsRetrievalNote: "按线路配置：导航任务中投影文件、网页与搜索，编辑审查保留原文；只影响之后的新结果";
        readonly settingsCacheWaitWarmupName: "等待缓存续热";
        readonly settingsCacheWaitWarmupNote: "等待子代理期间按缓存 TTL 轻量续热；默认用于 Kimi，其他线路需明确 TTL 并显式启用";
        readonly settingsCacheAffinityName: "账号缓存亲和";
        readonly settingsCacheAffinityNote: "多账号轮换时优先选前缀仍热的账号，低额度时让位；默认用于 Kimi，其他线路需证明账号级缓存并显式启用";
        readonly settingsPlanModePipelineName: "计划模式管线";
        readonly settingsPlanModePipelineNote: "澄清访谈收敛后自动进入计划模式出计划，再交审批（仅调度模式生效）；关闭后该模式会请用户手动输入 /plan";
        readonly settingsDispatchExecutionGuardName: "调度执行守卫";
        readonly settingsDispatchExecutionGuardNote: "执行期拦截子代理越权调用主控工具及等待子代理时的纯 sleep 空等；不改工具声明面，零损耗保护 Kimi 缓存";
        readonly settingsToolRunawayGuardName: "工具失控治理";
        readonly settingsToolRunawayGuardNote: "同一工具与参数连续重复时分级提醒；Kimi 保留第 12 次强停，其他线路只提醒";
        readonly settingsMediaToolsName: "媒体工具";
        readonly settingsMediaToolsNote: "统一注册 Codex 生图、Kimi 视频挂载与 MiniMax 视频工具；重载插件或重启后生效，Kimi 既有会话在工具表变化后会重建一次前缀缓存";
        readonly settingsTeamPolicyCacheGuardName: "智能体团队策略段";
        readonly settingsTeamPolicyCacheGuardNote: "把内置 Agent Teams 的策略段从系统提示词摘掉，改为开启团队协作时以尾部消息投递一次；会话中途切开关不再刷掉整段前缀缓存（默认开启）";
        readonly settingsThresholdName: "催促阈值";
        readonly settingsThresholdNote: "连续这么多轮没有进展时，提醒 agent 汇报一次";
        readonly settingsLanguageName: "输出语言";
        readonly settingsLanguageNote: "进展更新的标题与正文用哪种语言写";
        readonly settingsLanguageAuto: "自动（跟随对话）";
        readonly settingsLanguageZh: "中文";
        readonly settingsLanguageEn: "English";
        readonly settingsLanguageRu: "Русский";
        readonly settingsPanelName: "进展面板";
        readonly settingsPanelNote: "在右侧栏查看本次会话的全部进展";
        readonly settingsUnavailable: "这项设置当前不可修改（宿主没有开放配置表单）";
        readonly settingsSaveFailed: "保存失败，请稍后再试";
    };
    en: Record<"navTitle" | "progressTitle" | "progressGuideNote" | "markdownCopy" | "markdownCopied" | "markdownFootnotes" | "progressLatest" | "progressCount" | "progressExpand" | "progressCollapse" | "progressEmptyTitle" | "progressEmptyHint" | "rowPending" | "rowRunning" | "rowDone" | "rowError" | "rowExpand" | "rowCollapse" | "settingsHint" | "settingsOpen" | "settingsEnabledName" | "settingsEnabledNote" | "settingsCacheWarmupName" | "settingsCacheWarmupNote" | "settingsRetrievalName" | "settingsRetrievalNote" | "settingsCacheWaitWarmupName" | "settingsCacheWaitWarmupNote" | "settingsCacheAffinityName" | "settingsCacheAffinityNote" | "settingsPlanModePipelineName" | "settingsPlanModePipelineNote" | "settingsDispatchExecutionGuardName" | "settingsDispatchExecutionGuardNote" | "settingsToolRunawayGuardName" | "settingsToolRunawayGuardNote" | "settingsMediaToolsName" | "settingsMediaToolsNote" | "settingsTeamPolicyCacheGuardName" | "settingsTeamPolicyCacheGuardNote" | "settingsThresholdName" | "settingsThresholdNote" | "settingsLanguageName" | "settingsLanguageNote" | "settingsLanguageAuto" | "settingsLanguageZh" | "settingsLanguageEn" | "settingsLanguageRu" | "settingsPanelName" | "settingsPanelNote" | "settingsUnavailable" | "settingsSaveFailed", string>;
    'en-US': Record<"navTitle" | "progressTitle" | "progressGuideNote" | "markdownCopy" | "markdownCopied" | "markdownFootnotes" | "progressLatest" | "progressCount" | "progressExpand" | "progressCollapse" | "progressEmptyTitle" | "progressEmptyHint" | "rowPending" | "rowRunning" | "rowDone" | "rowError" | "rowExpand" | "rowCollapse" | "settingsHint" | "settingsOpen" | "settingsEnabledName" | "settingsEnabledNote" | "settingsCacheWarmupName" | "settingsCacheWarmupNote" | "settingsRetrievalName" | "settingsRetrievalNote" | "settingsCacheWaitWarmupName" | "settingsCacheWaitWarmupNote" | "settingsCacheAffinityName" | "settingsCacheAffinityNote" | "settingsPlanModePipelineName" | "settingsPlanModePipelineNote" | "settingsDispatchExecutionGuardName" | "settingsDispatchExecutionGuardNote" | "settingsToolRunawayGuardName" | "settingsToolRunawayGuardNote" | "settingsMediaToolsName" | "settingsMediaToolsNote" | "settingsTeamPolicyCacheGuardName" | "settingsTeamPolicyCacheGuardNote" | "settingsThresholdName" | "settingsThresholdNote" | "settingsLanguageName" | "settingsLanguageNote" | "settingsLanguageAuto" | "settingsLanguageZh" | "settingsLanguageEn" | "settingsLanguageRu" | "settingsPanelName" | "settingsPanelNote" | "settingsUnavailable" | "settingsSaveFailed", string>;
};
/** 本命名空间的字典键联合，供类型化 `t` 座位使用。 */
export type ProgressUpdatesLocaleKey = keyof typeof zh;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** 「进展更新」的界面文案。 */
        'dsh-progress-updates': ProgressUpdatesLocaleKey;
    }
}
//# sourceMappingURL=locales.d.ts.map