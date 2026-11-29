import type { Context } from '@deepseek-ai/cordis';
import type { ClinePassAccountPool } from './account-pool.ts';
import type { ClinePassEngine } from './engine.ts';
import type { ClinePassStore } from './store.ts';
import type { ClinePassModelSettingsStore } from './token-store.ts';
import type { ClinePassWebStatus } from '../../shared/cline-pass-contracts.ts';
export interface ClinePassToolsOptions {
    settings: ClinePassModelSettingsStore;
    accountPool: ClinePassAccountPool;
    store: ClinePassStore;
    engine: ClinePassEngine;
    status(): Promise<ClinePassWebStatus>;
    /** Whether the route is currently served by this plugin. */
    serving(): boolean;
}
/**
 * Register every `cline_pass_*` tool.
 * @returns one disposer bundle, or an empty list when no tools service exists.
 */
export declare function registerClinePassTools(ctx: Context, options: ClinePassToolsOptions): Array<() => void>;
//# sourceMappingURL=tools.d.ts.map