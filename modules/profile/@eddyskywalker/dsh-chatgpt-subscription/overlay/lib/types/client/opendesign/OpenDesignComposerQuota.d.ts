import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { SnapshotStore } from '../store.ts';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { OpenDesignWebStatus } from '../../shared/opendesign-contracts.ts';
export interface OpenDesignComposerQuotaProps {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory(): void;
}
/**
 * The composer badge for this line.
 *
 * Only OAuth accounts carry a control key, so only they have a wallet reading
 * at all; the badge shows the primary (else first) readable account's latest
 * balance and never triggers a read of its own — a poll must not fan out one
 * upstream call per account. A pasted-key-only pool renders nothing.
 *
 * The Design Plan endpoint also states the tier's allowance windows, each with
 * its own grant and what is left of it, so the badge shows the remaining share
 * of the narrowest window and draws it as a thin bar. A reading without a
 * measurable window keeps the bare balance, which is what every other line
 * renders.
 */
export declare function OpenDesignComposerQuota(props: OpenDesignComposerQuotaProps): React.JSX.Element;
/** The line's own number picker, exported so a test can pin the rule. */
export declare function selectOpenDesignFacts(status: OpenDesignWebStatus | null, _modelId?: string): ComposerQuotaFacts | null;
//# sourceMappingURL=OpenDesignComposerQuota.d.ts.map