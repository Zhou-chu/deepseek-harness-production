import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { WorkBuddyWebStatus } from '../../shared/workbuddy-contracts.ts';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { SnapshotStore } from '../store.ts';
export interface WorkBuddyComposerQuotaProps {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory(): void;
}
/**
 * Pick the most meaningful number for the badge.
 *
 * The three cases are deliberately distinct, because collapsing any two of them
 * states something the card does not know:
 *
 *   - a BOUNDED allowance is what a user spends down, so the cycle meter's
 *     remaining share wins the text slot when both exist, since that is the one
 *     that actually resets; the number is enough here and the shared badge draws
 *     no trailing meter, matching every sibling line's compact badge;
 *   - a reported share of ZERO is a measurement ("nothing left"), not a missing
 *     value: it renders `0%` at danger level and must never be confused with the
 *     unavailable case below;
 *   - a bare credit balance is a quantity with no percentage, so it is shown as
 *     a number and no meter bar is drawn beside it;
 *   - nothing reported at all (no status, no quota, no meter, no balance) is
 *     UNKNOWN: the badge says so and asks for a click, instead of fabricating a
 *     `0` that reads as "you are out of quota".
 *
 * `percent` is deliberately never carried: the WorkBuddy badge is text-only so it
 * matches the other lines' compact badges. A bar filled from a guess would be
 * worse than no bar, and this line has no sibling that draws one.
 */
export declare function selectBadgeFacts(status: WorkBuddyWebStatus | null, _modelId?: string): ComposerQuotaFacts | null;
export declare function WorkBuddyComposerQuota({ directory, loadModelDirectory }: WorkBuddyComposerQuotaProps): React.JSX.Element | null;
//# sourceMappingURL=WorkBuddyComposerQuota.d.ts.map