/**
 * WorkBuddy's account pool.
 *
 * This line is the one that adopts accounts it does not own: alongside the
 * accounts a user signs in through this plugin, it reads the CodeBuddy desktop
 * client's own `*.info` credentials so an existing IDE sign-in needs no second
 * login. Both kinds take part in scheduling through the shared
 * {@link AccountPoolCore}, and the difference is enforced here:
 *
 * - **managed** accounts were signed in through this plugin. They live in the
 *   pool's encrypted storage and may be deleted.
 * - **desktop** accounts belong to the IDE. Their credential is re-read from the
 *   IDE's file on every pick, because the IDE rotates it on its own schedule and
 *   a cached copy would go stale; they are never deleted, only hidden.
 */
import { LlmError } from '../common/llm-compat.ts';
import { AccountPoolCore, type PoolAccountShape, type PoolData } from '../common/account-pool.ts';
import type { CredentialStore } from '../token-store.ts';
import { FileCredentialStore, type WorkBuddyCredentials } from './token-store.ts';
import type { PoolAccountQuotaDto } from '../../shared/account-pool-contracts.ts';
import { type WorkBuddyAccountQuota, type WorkBuddyAccountRestrictionDto, type WorkBuddyAccountSummaryDto, type WorkBuddyPoolStateDto, type WorkBuddyRegion } from '../../shared/workbuddy-contracts.ts';
/** One pooled WorkBuddy account: the credential plus the facts the card renders. */
export interface WorkBuddyPoolAccount extends PoolAccountShape<WorkBuddyCredentials> {
    region: WorkBuddyRegion;
    nickname?: string;
    uin?: string;
    /** Which store owns the credential; only managed accounts may be deleted. */
    source: 'desktop' | 'managed';
    /** IDE file a desktop account came from; absent for managed accounts. */
    sourceFile?: string;
}
/** Encrypted pool file this line owns. */
export declare function workBuddyPoolPath(): string;
/**
 * Error code the adapter routes on when the WHOLE pool is paused.
 *
 * Deliberately not `RATE_LIMIT`: a pause says the pool will not be served at
 * all — the upstream barred accounts, it did not answer 429 for one request —
 * and confusing the two would send the user to wait out a window that has
 * nothing to do with their accounts. The pause lifts by itself and the RESTRICTED
 * accounts do not, so the remedy is also different.
 */
export declare const WORKBUDDY_POOL_PAUSED_CODE: "WORKBUDDY_POOL_PAUSED";
/**
 * Thrown instead of selecting an account while the whole pool is paused.
 *
 * Exported so the protocol worker's caller can tell "upstream barred two
 * accounts" (wait for the pause, then sign the restricted ones in again) from
 * "this request was rate limited". It is never reported as an upstream 429.
 */
export declare class WorkBuddyPoolPausedError extends LlmError {
    /** Unix milliseconds the pause lifts on its own; absent when nothing named one. */
    readonly pausedUntil: number | undefined;
    constructor(message: string, pausedUntil?: number);
}
/**
 * How long a second barred account stops the whole pool.
 *
 * Thirty minutes is the confirmed Wave 2A policy: long enough that an upstream
 * refusing every account is not hammered once per turn, short enough that a
 * transient bar does not take the line offline for a working day. When it
 * passes the pool resumes by itself — the restricted accounts do not, because
 * nothing upstream said they may serve again.
 */
export declare const WORKBUDDY_POOL_PAUSE_MS: number;
/**
 * Window in which a second, DIFFERENT barred account stops the whole pool.
 *
 * Measured from each refusal to the next. One barred account is that account's
 * problem and the rest still serve; two different accounts barred inside this
 * window is the pool's problem, because the same thing is about to happen to
 * the third.
 */
export declare const WORKBUDDY_RESTRICTION_ESCALATION_WINDOW_MS: number;
/** One account's `11140` as this pool's own document keeps it. */
export interface WorkBuddyPoolRestrictionRecord {
    /** Gateway code; {@link WORKBUDDY_RESTRICTED_ACCOUNT_CODE} is the only one recorded. */
    code: number;
    /** Upstream `msg` when one came with the code. Never a credential. */
    message?: string;
    /** Instant the gateway named, when it named one. Reported, never enforced. */
    until?: number;
    /** When this pool observed the refusal; drives the escalation window. */
    observedAt: number;
}
/** A pause of the WHOLE pool, as its own document keeps it. */
export interface WorkBuddyPoolPauseRecord {
    /** Composed sentence for the card; never a token. */
    reason: string;
    pausedSince: number;
    /** Unix milliseconds the pause lifts by itself. */
    pausedUntil: number;
    /** Account ids whose `11140` caused the pause, in observation order. */
    triggeredBy: string[];
}
/** Whole-pool state kept inside the pool document. */
export interface WorkBuddyPoolDocumentState {
    /** Account id → its `11140`. A restricted account is out of rotation. */
    restrictions: Record<string, WorkBuddyPoolRestrictionRecord>;
    pause?: WorkBuddyPoolPauseRecord;
}
/**
 * This line's pool document: the shared shape plus the pool-wide state.
 *
 * The state lives in the SAME document rather than a second store, so one
 * encrypted write keeps "which account may serve" and "may the pool serve at
 * all" in step: two documents could be observed half-updated, and the pool
 * would then select an account its own restriction record bars.
 */
export interface WorkBuddyPoolData extends PoolData<WorkBuddyPoolAccount> {
    pool?: WorkBuddyPoolDocumentState;
}
/**
 * Read whole-pool state out of a stored document.
 *
 * Absent means "no pool-wide state", which is exactly what a document written
 * before Wave 2A holds — and what an untouched pool still writes, so an install
 * that never met `11140` carries no extra keys at all. A malformed ENTRY is
 * dropped rather than failing the document: losing one memory of a refusal must
 * not make the accounts unreadable, while silently keeping an unparseable pause
 * could take the line offline forever.
 */
export declare function parseWorkBuddyPoolState(value: unknown): WorkBuddyPoolDocumentState | undefined;
/**
 * Validate and normalize one whole pool document.
 *
 * A record whose credential is unusable is dropped rather than repaired: the
 * account can always be adopted again from its file or by signing in again, and
 * keeping a credential-less row would offer the user an account nothing can use.
 */
export declare function parseWorkBuddyPoolData(value: unknown): WorkBuddyPoolData;
/**
 * One cached snapshot as the shared account card renders it.
 *
 * Only what the DTO states is published: every meter that measured a share
 * becomes a window, and a meter that measured none is dropped rather than drawn
 * at 0 — which would claim an unspent allowance no reading supports.
 *
 * Exported for the pool's regression tests; the card only reaches it through
 * the summary hook.
 */
export declare function workBuddyPoolQuota(snapshot: WorkBuddyAccountQuota): PoolAccountQuotaDto | undefined;
export interface WorkBuddyAccountPoolOptions {
    /** Credential store the desktop scan reads through; the pool owns scheduling. */
    store?: FileCredentialStore;
    /** Test seam; production builds the platform backend from the pool path. */
    backend?: CredentialStore<PoolData<WorkBuddyPoolAccount>>;
    maxAccounts?: number;
    /**
     * The settings selection: the account the user pinned and the ones hidden.
     *
     * Read on every pick rather than captured once, because both change from the
     * settings card while the adapter is serving requests.
     */
    selection?: () => {
        selectedAccountId: string | null;
        hiddenAccountIds: readonly string[];
    };
}
/**
 * WorkBuddy's account pool.
 *
 * Desktop accounts are adopted into the pool so they can be scheduled and
 * cooled down like any other, but they stay owned by the IDE: the pool refreshes
 * their credential from the IDE's own file on every pick, and deletion is
 * refused for them.
 */
export declare class WorkBuddyAccountPool extends AccountPoolCore<WorkBuddyCredentials, WorkBuddyPoolAccount, WorkBuddyAccountSummaryDto> {
    private readonly store;
    private readonly options_selection;
    /**
     * Older settings key → the id the account has now.
     *
     * A pin or a hide written before the identity fix names its account by the
     * old name-derived key. Kept in step by {@link read}, which every routing
     * decision goes through, so the mapping is never stale when it is consulted.
     */
    private readonly legacyIds;
    /**
     * Per-model parks, in memory only: account id → model → the instant it lifts.
     *
     * The subscription meters an account × MODEL over a 24h window (429 `code
     * 6004` names when it lifts), so cooling the whole ACCOUNT for one exhausted
     * model throws away every other model that account can still serve. Process
     * local on purpose, like the sibling gateway's model cooldowns: the window is
     * short, and a restart re-measures it with the first request rather than
     * trusting a stale timestamp.
     */
    private readonly modelCooldowns;
    /**
     * Whole-pool state as of the LAST load through {@link loadPoolData}.
     *
     * A cache rather than a read per check: eligibility runs once per account per
     * pick, and asking the encrypted store each time would pay a DPAPI unprotect
     * per candidate. Every read and every mutation loads the document first, so
     * this cannot be stale for longer than one storage round trip.
     */
    private restrictions;
    private pause;
    constructor(options?: WorkBuddyAccountPoolOptions);
    /**
     * Load the pool, refreshing the legacy-key index on the way.
     *
     * Every routing decision and mutation goes through this method before it
     * consults the settings selection, so building the index here is what keeps
     * a pin written before the identity fix resolvable when
     * {@link resolveSelectionId} is asked for it.
     */
    protected loadPoolData(): Promise<PoolData<WorkBuddyPoolAccount>>;
    /** Keep the pool-wide cache in step with the document just loaded. */
    private observePoolState;
    /** This account's live `11140`, matched through every key it answers to. */
    private restrictionFor;
    /** The pause that is still running, or undefined when it lifted or never began. */
    private activePause;
    /** The error every selection raises while the pool is paused. */
    private pausedError;
    /**
     * Record an account-scoped refusal reported by the protocol worker.
     *
     * This is the ONE entry point for `11140`, and the policy it implements is
     * the confirmed Wave 2A one:
     *
     * - the first barred account leaves rotation immediately and its restriction
     *   is PERSISTED (in the pool document, so a second pool instance over the
     *   same store sees it), while every other account keeps serving;
     * - a SECOND, different account barred within
     *   {@link WORKBUDDY_RESTRICTION_ESCALATION_WINDOW_MS} pauses the whole pool
     *   for {@link WORKBUDDY_POOL_PAUSE_MS} — during which no account is selected
     *   at all — and that pause is persisted too;
     * - the pause lifts by itself, the restricted accounts do NOT: only a
     *   completed sign-in ({@link addAccount}) puts one back in rotation.
     *
     * Only {@link WORKBUDDY_RESTRICTED_ACCOUNT_CODE} is accepted. `11128` is the
     * channel/request-shape block and `11158` is one model an account has no
     * entitlement for; neither says the ACCOUNT may not serve, so recording either
     * would take a working account out of rotation and — with two inside the
     * window — stop the whole pool over a request-shape mistake. The call is
     * therefore refused loudly, which keeps that misrouting visible in a test or a
     * log instead of silently barring a healthy account.
     */
    markAccountRestriction(accountId: string, restriction: WorkBuddyAccountRestrictionDto): Promise<void>;
    /** Clear one account's restriction; a completed sign-in is what does this. */
    private clearRestriction;
    /**
     * Whole-pool state for the wire: whether the pool is paused, why, until when,
     * which accounts are barred, and where this document lives.
     *
     * `pausedUntil` is the pause's remaining time in absolute form, which is what
     * a card can count down and a route can answer without a second call. An
     * expired pause is reported as not paused — it never needs a write to lift.
     */
    poolState(): Promise<WorkBuddyPoolStateDto>;
    /** Map a settings key from before the identity fix onto the account's real id. */
    private resolveSelectionId;
    /**
     * Adopt any desktop credential the pool does not know yet.
     *
     * The IDE's directory is the source of truth for its own accounts, so a
     * credential that appears there joins the pool. Nothing is ever removed: a
     * file that disappears (the IDE signed out, a profile was moved) leaves the
     * account in place, where the user can hide or delete the managed ones.
     */
    syncDesktopAccounts(): Promise<WorkBuddyAccountSummaryDto[]>;
    /**
     * A stale `authStatus` is cleared once the credential in force has moved on.
     *
     * The marker records that ONE token was refused; it does not record that the
     * sign-in is gone. This line can still produce it from a token-endpoint
     * refusal, and the copy that refusal was about can be replaced afterwards by
     * whoever owns it — the IDE rotates a desktop account's token on its own
     * schedule, and the daily check-in renews a managed one and writes it back to
     * this plugin's store. Nothing else in the system ever revisits an
     * `authStatus`, so without this a row stays out of rotation for good and the
     * card keeps saying "需要重新登录" for an account that is signed in.
     *
     * The verdict is re-checked against what the store holds NOW: a row whose
     * account has a DIFFERENT, unexpired token is routable again and adopts it,
     * while a row still holding the refused token keeps its marker — that one
     * really does need a sign-in.
     */
    private healStaleAuthFailures;
    /** Account summaries, with a marker the credentials have outlived cleared. */
    listAccounts(): Promise<WorkBuddyAccountSummaryDto[]>;
    /**
     * Pick an account, healing a stale marker first.
     *
     * The healing belongs on the request path, not only on the card: an account
     * marked expired is excluded by the core's eligibility rule, so until the
     * marker is gone the next request is answered with "全部 N 个账号都需要重新登录"
     * for a credential the store has already replaced.
     */
    getEffectiveAccount(excludeIds?: ReadonlySet<string>, fetchFn?: typeof fetch, forceRefresh?: boolean): Promise<{
        account: WorkBuddyPoolAccount;
        credentials: WorkBuddyCredentials;
    }>;
    /**
     * Pick the account for the next request.
     *
     * A desktop account's credential is re-read from the IDE's file first: the IDE
     * refreshes its own token, so the copy the pool adopted can be older than what
     * is on disk.
     */
    getEffectiveCredential(excludeIds?: ReadonlySet<string>, fetchFn?: typeof fetch, model?: string): Promise<{
        account: WorkBuddyPoolAccount;
        credentials: WorkBuddyCredentials;
    }>;
    /**
     * Park ONE model on one account; every other model keeps serving.
     *
     * Returns the instant the park lifts, or undefined for a non-positive
     * duration (which clears any existing park rather than extending it).
     */
    markModelCooldown(accountId: string, model: string, durationMs: number): number | undefined;
    /** When this account's park on this model lifts, or undefined when it may serve. */
    modelCooldownUntil(accountId: string, model: string, now?: number): number | undefined;
    /**
     * The models this account is parked on right now, with the instant each park
     * lifts.
     *
     * Only LIVE parks are reported: a window that has passed is dropped here, so
     * the card never shows a model that may already serve. The lift instant is
     * the one the upstream named, stored verbatim by
     * {@link markModelCooldown}; it is never recomputed from a duration that has
     * since drifted, because a re-derived instant would drift with it.
     */
    private liveModelCooldowns;
    /**
     * Clear one account's cooldown AND the models it is parked on.
     *
     * The card's "reset cooldown" button promises the account is usable again. A
     * model park is a cooldown too — the account stays eligible, but it still
     * refuses the model the request wants — so leaving the park behind would
     * report a reset that did not happen, and the park would outlive the only
     * control the user has over it.
     *
     * The base write comes first: it is the half that can fail, and a failed
     * write must leave the account's state as it was rather than half-cleared.
     */
    clearCooldown(accountId: string): Promise<void>;
    /** Accounts currently parked on one model, with lifted entries pruned on the way. */
    private parkedAccountIds;
    /**
     * Whether another account besides `triedAccountIds` can serve THIS model.
     *
     * The plain {@link hasAnotherAvailableAccount} answers for any model, so a
     * rotation loop that consulted it would keep trying while every remaining
     * account is parked on the model it is asking for — turning one exhausted
     * window into a burst of refused requests.
     */
    hasAnotherAvailableAccountFor(triedAccountIds: ReadonlySet<string>, model: string): Promise<boolean>;
    /**
     * Whether another account may serve right now.
     *
     * Answered from ONE read that also carries the pool-wide state, and false
     * while the pool is paused: the rotation loop consults this before retrying,
     * so a pause has to end the loop there rather than after another selection it
     * would only refuse.
     */
    hasAnotherAvailableAccount(triedAccountIds: ReadonlySet<string>): Promise<boolean>;
    /**
     * Whether an account may serve a request.
     *
     * A hidden account keeps its place, its alias and its history, but the user
     * has taken it out of this plugin's rotation, so it is not eligible.
     */
    protected isEligible(account: WorkBuddyPoolAccount, now: number, triedAccountIds?: ReadonlySet<string>): boolean;
    private selection;
    /**
     * Add or re-authorize one account, settling its identity first.
     *
     * A completed browser sign-in states the display name but not always the uid,
     * while the IDE's own file for the same account states the uid. Passing the
     * raw response through would key the login under the name and the file under
     * the uid, so the pool would hold the same account twice — the duplicate this
     * fix exists to remove. Resolving from the credential's own token before the
     * dedupe key is computed is what makes the two paths agree.
     */
    addAccount(credentials: WorkBuddyCredentials, alias?: string): Promise<WorkBuddyPoolAccount>;
    /**
     * Remove one account inside a transaction.
     *
     * A desktop account is refused: the plugin does not own that credential file,
     * so removing it from the pool would strand the IDE's session while telling
     * the user their account was deleted. Hiding is the supported action there.
     */
    protected deleteAccountFromPool(data: PoolData<WorkBuddyPoolAccount>, accountId: string): void;
}
//# sourceMappingURL=account-pool.d.ts.map