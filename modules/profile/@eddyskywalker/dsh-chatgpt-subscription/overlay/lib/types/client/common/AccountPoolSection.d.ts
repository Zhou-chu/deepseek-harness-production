import React, { type ReactNode } from 'react';
import type { AccountPoolStatusDto, AccountRotationStrategy, PoolAccountSummaryDto } from '../../shared/account-pool-contracts.ts';
import { type AccountPoolLabels } from './account-pool-labels.ts';
export type { AccountPoolLabels } from './account-pool-labels.ts';
export interface AccountPoolSectionProps<TAccount extends PoolAccountSummaryDto = PoolAccountSummaryDto> extends Omit<Pick<AccountPoolStatusDto, 'activeAccountId' | 'rotationStrategy'>, 'accounts'> {
    accounts: TAccount[];
    /** Label set of the hosting tab; see {@link AccountPoolLabels}. */
    labels: AccountPoolLabels;
    /** Action currently in flight, used to disable every control at once. */
    busy: string | null;
    /** Overrides the login button text while a sign-in flow is running. */
    loginBusyLabel?: string;
    onLogin(): void;
    /**
     * Replaces the single header button with the provider's own entry points.
     *
     * A line whose sign-in has more than one entry point (two regional deployments,
     * a second sign-in method) replaces the default button with its own; a line that
     * has exactly one keeps the default button.
     */
    renderLoginActions?(): ReactNode;
    onSetPrimary(accountId: string): void;
    onDelete(accountId: string): void;
    onClearCooldown(accountId: string): void;
    /** Offered on an account whose credential no longer authenticates. */
    onRelogin?(accountId: string): void;
    onSetStrategy(strategy: AccountRotationStrategy): void;
    /** Provider-specific detail rows, rendered before the shared ones. */
    renderDetails?(account: TAccount): ReactNode;
    /**
     * Whether this line has a quota concept at all.
     *
     * Quota follows the account, so an account the host never read shows "no
     * quota read yet" instead of nothing — but only on a line that reads quota in
     * the first place. A line without one (Ollama: spend, no allowance) leaves
     * this off and its rows stay silent about quota.
     */
    showQuota?: boolean;
    /**
     * Provider-specific per-account buttons, rendered before the shared ones.
     *
     * Used by a line that adopts accounts it does not own: hiding or restoring
     * an externally-managed account replaces the delete it must never offer.
     */
    renderAccountActions?(account: TAccount): ReactNode;
    /**
     * Replaces the shared per-account quota block with the line's own.
     *
     * The shared block draws one labelled bar per window, which is right for most
     * lines. Kimi's membership splits into two independent monthly pools and a
     * two-tier staff of windows, and it reads better with the plan's own artwork;
     * that line supplies this instead of teaching the shared block its vocabulary.
     */
    renderQuota?(account: TAccount, index: number, now: number): ReactNode;
    /**
     * Shared detail rows to leave out for this line.
     *
     * A line that draws its own footer already states when the account last served
     * a request, so repeating the same fact one line above it reads like two
     * different readings of the same thing.
     */
    omitDetails?: ReadonlyArray<'email' | 'expires' | 'lastUsed'>;
    /** Extra class on the account card, so a line can restyle its own shell. */
    accountCardClassName?: string;
    /** Extra controls inside the group, after the account list. */
    children?: ReactNode;
}
/** Format one account timestamp the way every tab renders it. */
export declare function formatAccountDate(ms?: number): string;
/** The labels the remaining-time text needs; every tab's set carries them. */
export type CooldownRemainingLabels = Pick<AccountPoolLabels, 'cooldownLeft' | 'cooldownRemaining' | 'cooldownRemainingSeconds'>;
/**
 * The remaining cooldown, in the reader's own words.
 *
 * Whole minutes while a minute or more is left, minutes and seconds below
 * that, and the seconds alone under a minute: "剩 1 分" for the last 59
 * seconds is a lie, and "剩 0 分 42 秒" is unreadable.
 */
export declare function formatCooldownRemaining(remainingMs: number, labels: CooldownRemainingLabels): string;
/** Whether one account currently carries a live 429 cooldown. */
export declare function isCoolingDown(account: PoolAccountSummaryDto, now?: number): boolean;
/**
 * The account-management group every provider tab renders.
 *
 * One component rather than four near-identical blocks: the account card, its
 * badges and the rotation-strategy picker are identical across providers, and
 * only the identity details differ.
 *
 * Credential storage is deliberately NOT shown here. Where the host keeps a
 * token is not a setting a user can act on, and rendering it as a labeled row
 * invited exactly that reading; several lines' notices went further and printed
 * the credential file's path.
 */
export declare function AccountPoolSection<TAccount extends PoolAccountSummaryDto = PoolAccountSummaryDto>(props: AccountPoolSectionProps<TAccount>): React.ReactElement;
//# sourceMappingURL=AccountPoolSection.d.ts.map