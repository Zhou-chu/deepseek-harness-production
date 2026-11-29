/**
 * The WorkBuddy subscription settings card.
 *
 * Markup only: every piece of state, every effect and every request this card
 * makes lives in 'useWorkBuddySection.ts', which returns one named shape the JSX
 * below reads. The two files are the split of a single 885-line component — the
 * behaviour is unchanged, and this one should stay render-shaped.
 *
 * Three line-private facts are drawn here rather than taught to a shared
 * component, because none of them belongs to any other line:
 *
 *   - the whole-pool pause. A pause is a decision about the POOL — nothing is
 *     routable — and no per-account field can express it, so it is stated before
 *     the account list and never softened into "3 accounts available";
 *   - the per-model park. The upstream refuses one MODEL (429) while the account
 *     keeps serving the rest, so the row names the model and when it lifts;
 *   - the account-scoped restriction, which bars the account itself.
 */
import React from 'react';
import type { PoolStorageDto } from '../../shared/contracts.ts';
import type { WorkBuddyAccountRestrictionDto, WorkBuddyPoolStateDto, WorkBuddyModelCredits, WorkBuddyRegion } from '../../shared/workbuddy-contracts.ts';
import { type WorkBuddySectionProps } from './useWorkBuddySection.ts';
import { zh } from './locales.ts';
/**
 * The consumption rate of one model, as the settings row states it.
 *
 * The gateway publishes one rate per region and the official CodeBuddy picker
 * spells it beside a model as `6.67x`; the row uses the same shape behind the
 * section's own label. Which rates reach the row depends on what the card knows
 * about the account, and the two cases are deliberately different:
 *
 * - A KNOWN region shows that region's rate and nothing else. Borrowing the
 *   sibling region's number would state a price this account never pays —
 *   measured 2026-10-09, `deepseek-v4.1-flash` is `0.11` on cn against `0.00`
 *   on intl, and the backends reject a model asked of the wrong region anyway.
 * - An UNKNOWN region (no account read back yet) shows both rates when the
 *   backends disagree, so the row is honest about the range instead of picking
 *   one of them. When they agree there is nothing to disambiguate.
 *
 * The two-region form is assembled entirely from the caller's labels: the
 * qualifier comes from `labels.region(value, key)` and the join from
 * `labels.pair(first, second)`, so the dictionary owns the region nouns, the
 * bracket glyphs AND the separator. Nothing about the two-region string is
 * spelled in this file, which is the point — the glyphs differ per language
 * (`倍率 0.11x（国区） / 0.00x（国际区）` in Chinese,
 * `Multiplier 0.11x (China) / 0.00x (International)` in English) and a
 * separator chosen here would be right in at most one of them.
 *
 * `null` means "this row states no rate"; the caller drops it from the hint
 * array rather than rendering a placeholder, because a guessed rate on a spend
 * figure is worse than a missing one. `'0.00'` is a declaration — this model
 * consumes no allowance — so it renders like any other value.
 */
export declare function creditMultiplierHint(credits: WorkBuddyModelCredits | undefined, region: WorkBuddyRegion | null, labels: {
    multiplier: string;
    region: (value: string, key: WorkBuddyRegion) => string;
    pair: (first: string, second: string) => string;
}): string | null;
/** Mask a UIN so the card shows identity without publishing the full number. */
export declare function maskUin(uin?: string | null): string;
/** The subset of the card's words a pool-state sentence needs. */
export type PoolStateLabels = Pick<typeof zh, 'poolState' | 'poolPaused' | 'poolPausedReason' | 'poolPausedUntil' | 'poolPausedManual' | 'poolRestrictedCount' | 'poolStorageLabel' | 'poolStorageEncrypted' | 'poolStoragePlain' | 'poolStorageBackendKeyring' | 'poolStorageBackendCredentials' | 'poolStorageBackendDpapi' | 'poolStorageBackendKeychain' | 'poolStorageUnavailableKeyring' | 'poolStorageUnavailableCredentials' | 'poolStorageUnavailableStore'>;
/**
 * The store that actually holds the pool document, in the reader's words.
 *
 * One label per BACKEND and not per configured value: `keyring` resolves to DPAPI
 * on Windows, the Keychain on macOS and the Secret Service on Linux, so a reader
 * looking at an unreadable pool needs to know which store answered. Every branch
 * is spelled out, so a new backend cannot reach the card as a raw fallback.
 */
export declare function poolStorageBackendLabel(storage: PoolStorageDto, t: PoolStateLabels): string;
/** Why the configured store is not usable here, in the reader's language. */
export declare function poolStorageUnavailableLabel(storage: PoolStorageDto, t: PoolStateLabels): string | null;
/** The one-line storage description, or null when the host reports no pool store. */
export declare function poolStorageLine(storage: PoolStorageDto | undefined, t: PoolStateLabels): string | null;
/**
 * The sentences the whole-pool banner states, in order of importance.
 *
 * Exported because it is the rule this card exists to get right: a paused pool
 * has to reach the screen as "nothing is routable", never as a healthy account
 * count. `now` is a parameter so one render walks one instant.
 */
export declare function poolStateLines(pool: WorkBuddyPoolStateDto | undefined, t: PoolStateLabels, now: number): {
    paused: boolean;
    restrictedCount: number;
    lines: string[];
};
/** The account-scoped refusal, as one sentence plus when it lifts. */
export declare function restrictionLines(restriction: WorkBuddyAccountRestrictionDto | undefined, t: Pick<typeof zh, 'restrictedAccount' | 'liftsIn' | 'restrictedAccountMessage'>): string[];
export declare function WorkBuddySection({ onModelChange, loadModelDirectory }: WorkBuddySectionProps): React.ReactElement;
//# sourceMappingURL=WorkBuddySection.d.ts.map