import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { SnapshotStore } from '../store.ts';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { ClinePassWebStatus } from '../../shared/cline-pass-contracts.ts';
export interface ClinePassComposerQuotaProps {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory(): void;
}
/**
 * The composer badge for this line.
 *
 * Quota follows the ACCOUNT, and a pool has several. The badge therefore shows
 * the most-consumed window across the accounts the host has already read, which
 * is the one that will stop the next request first. Its own 60 s poll is a plain
 * read, so a poll never fans out one upstream call per account; only an explicit
 * click on the badge asks the host for the forced refresh, the same POST the
 * card's own "refresh usage" button drives — which is exactly what the shared
 * badge's `refresh` argument is for, and what this line used to drop.
 */
export declare function ClinePassComposerQuota(props: ClinePassComposerQuotaProps): React.JSX.Element;
/** The line's own number picker, exported so a test can pin the rule. */
export declare function selectClinePassFacts(status: ClinePassWebStatus | null, _modelId?: string): ComposerQuotaFacts | null;
//# sourceMappingURL=ClinePassComposerQuota.d.ts.map