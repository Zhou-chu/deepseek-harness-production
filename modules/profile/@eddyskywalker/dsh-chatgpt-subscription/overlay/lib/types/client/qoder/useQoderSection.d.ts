import type { AccountRotationStrategy } from '../../shared/account-pool-contracts.ts';
import { type QoderAccountSummaryDto, type QoderAdoptResultDto, type QoderConnectionDto, type QoderLoginFlowStatus, type QoderModelOption, type QoderReasoningEffort, type QoderRegion, type QoderStatusDto } from '../../shared/qoder-contracts.ts';
import type { AccountPoolLabels } from '../common/AccountPoolSection.tsx';
import { zh } from './locales.ts';
/** 卡片渲染的键。与兄弟卡片一样用自己的字典。 */
export type Translate = (key: keyof typeof zh) => string;
/** 本卡片的字典；身份稳定，依赖它的 effect 才不会每次渲染重建。 */
export declare const fallbackTranslate: Translate;
/**
 * 本线路的缓存统计（本机自报，token 维度）。
 *
 * 三个数都是 token，没有金额：Qoder 订阅没有公开的 token 单价（计划 §5），
 * 拿编的费率算出「省了 N 元」是撒谎。
 */
export interface QoderCacheStats {
    cacheReadTokens: number;
    missedInputTokens: number;
    cacheWriteTokens: number;
    /** 这些数字覆盖了几次请求；没有它就不知道样本有多大。 */
    requests: number | null;
}
/**
 * 从一份 status 里取缓存统计；取不到返回 null。
 *
 * 返回 null 而不是零值对象，是因为「上游没报」与「报了个 0」在卡片上必须长得不一样：
 * 前者显示占位符，后者显示真实的 0%。
 */
export declare function readCacheStats(status: QoderStatusDto | null): QoderCacheStats | null;
/**
 * 缓存命中率 = 缓存读入 /（缓存读入 + 未命中输入）。
 *
 * 分母为 0 时返回 **null**，卡片据此画占位符：把「没有样本」写成 0% 是谎报。
 */
export declare function cacheHitRatio(stats: QoderCacheStats | null): number | null;
export interface QoderSectionProps {
    onModelChange?: () => void;
}
/** 账号卡片上的一个动作。 */
export type QoderAccountAction = 'set-primary' | 'delete' | 'clear-cooldown' | 'relogin';
/** 视图可以消费的全部内容，按「会变的事实 / 从答案派生的 / 能触发的」分组。 */
export interface QoderSectionView {
    state: {
        status: QoderStatusDto | null;
        loading: boolean;
        busy: string | null;
        error: string | null;
        connection: QoderConnectionDto | null;
        adoptResult: QoderAdoptResultDto | null;
        /** 手工粘贴的 PAT；提交后立即清空，只在这一行的受控输入里存在。 */
        pasteValue: string;
        /** 下一次浏览器登录 / PAT 粘贴按哪个区域发起。 */
        region: QoderRegion;
        /** 手工粘贴兜底是否展开（没有进行中的流程时默认收起）。 */
        pasteOpen: boolean;
        contextDrafts: Record<string, string>;
        savingModel: string | null;
    };
    derived: {
        accounts: QoderAccountSummaryDto[];
        models: QoderModelOption[];
        /** 上下文窗口编辑器的行：只有勾选了的模型才有可覆盖的窗口。 */
        contextModels: QoderModelOption[];
        overrideCount: number;
        login: QoderLoginFlowStatus | null;
        quota: QoderStatusDto['quota'];
        authenticated: boolean;
        poolLabels: AccountPoolLabels;
        /** 缓存统计；host 未下发时为 null（卡片显示占位而不是 0%）。 */
        cache: QoderCacheStats | null;
        /** 缓存命中率；没有样本时为 null。 */
        cacheHitRatio: number | null;
    };
    actions: {
        setRegion(region: QoderRegion): void;
        login(region: QoderRegion): Promise<void>;
        cancelLogin(): Promise<void>;
        submitPaste(): Promise<void>;
        setPasteValue(value: string): void;
        togglePaste(): void;
        adopt(): Promise<void>;
        clearAdoptResult(): void;
        accountAction(action: QoderAccountAction, accountId: string): Promise<void>;
        setStrategy(strategy: AccountRotationStrategy): Promise<void>;
        toggleModel(modelId: string, enabled: boolean): void;
        setAllModels(enabled: boolean): void;
        saveContextWindow(modelId: string): Promise<void>;
        resetContextWindow(modelId: string): Promise<void>;
        resetAllContextWindows(): Promise<void>;
        updateContextDraft(modelId: string, draft: string): void;
        setDefaultReasoningEffort(effort: QoderReasoningEffort | null): Promise<void>;
        refreshQuota(): Promise<void>;
        refreshCatalog(): Promise<void>;
        testConnection(): Promise<void>;
    };
}
export declare function useQoderSection({ onModelChange }?: QoderSectionProps): QoderSectionView;
//# sourceMappingURL=useQoderSection.d.ts.map