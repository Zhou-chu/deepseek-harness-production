/**
 * 「派发卡片」在 locale 服务里的命名空间。
 *
 * 与其余线路同一个命名习惯（`dsh-<线路>`）：账单相关的文案自成一表，
 * 不去占本插件通用字典的键位。
 */
export declare const NS_DISPATCH_LEDGER: "dsh-dispatch-ledger";
/** 中文文案。 */
export declare const zh: {
    mandateTitle: string;
    mandateTitleFork: string;
    mandatePreparing: string;
    mandateRunning: string;
    mandateDone: string;
    mandateFailed: string;
    mandateExpand: string;
    mandateCollapse: string;
    mandateBrief: string;
    mandateRun: string;
    mandateIdem: string;
    mandateRoute: string;
    mandateTask: string;
    mandateBoundary: string;
    mandateFollowup: string;
    mandateBody: string;
    mandateResult: string;
    mandateRawShow: string;
    mandateRawHide: string;
    mandateNoHeader: string;
    mandateNoBody: string;
};
/** 该表全部键。 */
export type DispatchLedgerLocaleKey = keyof typeof zh;
/** 英文文案。 */
export declare const en: Record<DispatchLedgerLocaleKey, string>;
/** 注册进 locale 服务的双语字典。 */
export declare const dictionaries: {
    zh: {
        mandateTitle: string;
        mandateTitleFork: string;
        mandatePreparing: string;
        mandateRunning: string;
        mandateDone: string;
        mandateFailed: string;
        mandateExpand: string;
        mandateCollapse: string;
        mandateBrief: string;
        mandateRun: string;
        mandateIdem: string;
        mandateRoute: string;
        mandateTask: string;
        mandateBoundary: string;
        mandateFollowup: string;
        mandateBody: string;
        mandateResult: string;
        mandateRawShow: string;
        mandateRawHide: string;
        mandateNoHeader: string;
        mandateNoBody: string;
    };
    en: Record<"mandateTitle" | "mandateTitleFork" | "mandatePreparing" | "mandateRunning" | "mandateDone" | "mandateFailed" | "mandateExpand" | "mandateCollapse" | "mandateBrief" | "mandateRun" | "mandateIdem" | "mandateRoute" | "mandateTask" | "mandateBoundary" | "mandateFollowup" | "mandateBody" | "mandateResult" | "mandateRawShow" | "mandateRawHide" | "mandateNoHeader" | "mandateNoBody", string>;
};
//# sourceMappingURL=locales.d.ts.map