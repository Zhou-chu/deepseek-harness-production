import type { Context } from '@deepseek-ai/cordis';
import { type QianwenStatusDto } from '../../shared/qianwen-token-plan-contracts.ts';
import { QianwenCredentialStore, QianwenSettingsStore } from './token-store.ts';
export interface QianwenRouteOptions {
    fetchFn?: typeof fetch;
    serving?: boolean | (() => boolean);
    conflict?: string | null | (() => string | null);
}
export declare function getQianwenTokenPlanWebStatus(store: QianwenCredentialStore, settingsStore: QianwenSettingsStore, options?: QianwenRouteOptions): Promise<QianwenStatusDto>;
/** Route table mirrored by src/client/qianwen-token-plan/api.ts. */
export declare function registerQianwenTokenPlanRoutes(ctx: Context, store: QianwenCredentialStore, settingsStore: QianwenSettingsStore, options?: QianwenRouteOptions): () => void;
//# sourceMappingURL=routes.d.ts.map