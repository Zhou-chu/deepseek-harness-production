import { LlmAdapter, ReasoningEffortId, type GenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { PROVIDER_ID, PROVIDER_NAME } from './types.ts';
import { FileCredentialStore, FileModelSettingsStore, type WorkBuddyPreferenceStore } from './token-store.ts';
import { type WorkBuddyModelEntry } from './model-catalog.ts';
import { type AttachmentImageReader } from './mapper.ts';
import { type WorkBuddyAccountRestrictionDto } from '../../shared/workbuddy-contracts.ts';
import { LlmError } from '../common/llm-compat.ts';
import type { WorkBuddyCredentials } from './token-store.ts';
import { type WorkBuddyUsageLedger } from './guardrails.ts';
/**
 * Effort this route materializes when the caller names none.
 *
 * Preference order: the user's configured level when the model accepts it,
 * otherwise the level the gateway's own catalog declares for that model (the
 * same default the official CLI applies), otherwise nothing — which leaves the
 * provider's own default in charge. A configured level the model does not
 * accept is ignored rather than sent, since the endpoint rejects an unsupported
 * level with `code 11150`.
 */
export declare function resolveDefaultReasoningEffort(efforts: readonly string[], configuredEffort?: string | null, modelDefaultEffort?: string | null): ReasoningEffortId | undefined;
/** Cooldown a 429 imposes when the service names no reset instant. */
export declare const POOL_COOLDOWN_MS: number;
/**
 * The account pool this adapter drives, declared STRUCTURALLY.
 *
 * The pool module (`account-pool.ts`) and the settings routes are outside this
 * file's boundary — Wave 3 owns them — so the adapter cannot import the class.
 * Declaring the shape it calls has one property that matters here: this file is
 * typechecked against the CONTRACT, so a method renamed on the pool side fails
 * the build instead of failing at run time in the middle of a rotation loop.
 *
 * `markAccountRestriction` is the one member the pool worker FROZE for Wave 2B:
 * code 11140 is an account verdict (who is asking), not a model verdict, and a
 * `cooldownUntil` on the account or on a model cannot express "this account is
 * barred from everything".
 */
export interface WorkBuddyAccountPool {
    listAccounts(): Promise<readonly {
        id: string;
    }[]>;
    getEffectiveCredential(tried: ReadonlySet<string>, fetchFn: typeof fetch, model?: string): Promise<{
        account: {
            id: string;
        };
        credentials: WorkBuddyCredentials;
    }>;
    renewCredential(accountId: string, fetchFn: typeof fetch, current: WorkBuddyCredentials): Promise<WorkBuddyCredentials>;
    hasAnotherAvailableAccount(tried: ReadonlySet<string>): Promise<boolean>;
    hasAnotherAvailableAccountFor(tried: ReadonlySet<string>, model: string): Promise<boolean>;
    markCooldown(accountId: string, ms: number, reason: string): Promise<unknown>;
    markModelCooldown(accountId: string, model: string, until: number): void;
    /** Freeze this account out of every model after code 11140. */
    markAccountRestriction(accountId: string, restriction: WorkBuddyAccountRestrictionDto): Promise<void>;
}
/**
 * The pool's own "everything is stopped" error.
 *
 * Read structurally (by `name`) rather than by `instanceof`: the class lives in
 * the pool module this file may not import, and a plugin build that loaded the
 * pool and the adapter through two module instances would fail an `instanceof`
 * check that the name comparison passes.
 */
export interface WorkBuddyPoolPausedErrorLike extends Error {
    name: 'WorkBuddyPoolPausedError';
    /** Why the whole pool is stopped; composed by the host, never a token. */
    pauseReason?: string;
    /** Unix milliseconds the pause lifts on its own, when it does. */
    pausedUntil?: number;
}
/** Whether one thrown value is the pool's whole-pool pause. */
export declare function isPoolPausedError(error: unknown): error is WorkBuddyPoolPausedErrorLike;
/**
 * Which of the account's models the picker may offer.
 *
 * The stored list is kept relative to what the ACCOUNT can serve, and the
 * shipped default is not a stored preference: a user who never visited the
 * picker has exactly the shipped defaults stored, and that state has to mean
 * "everything this account can serve" — otherwise a model the catalog gained
 * after the last visit would be hidden from someone who never hid it.
 */
export declare function resolveEnabledModelIds(stored: readonly string[], available: readonly string[], enabled?: boolean): string[];
/** Most system texts this process remembers (FIFO beyond it). */
export declare const REFUSED_SYSTEM_MEMORY_LIMIT = 256;
/** Remember one refused system text, evicting the oldest past the limit. */
export declare function rememberRefusedSystemKey(key: string): void;
/** Whether this process has already been refused for that system text. */
export declare function refusedSystemKeyKnown(key: string): boolean;
/** How many system texts are remembered (test and diagnostics seam). */
export declare function refusedSystemKeyCount(): number;
/** Forget every remembered refusal (test seam; never called by the adapter). */
export declare function clearRefusedSystemKeys(): void;
export interface WorkBuddyAdapterOptions {
    /**
     * Per-account daily token counters behind the local guardrails.
     *
     * Absent means the guardrails cannot be evaluated, so a deployment without it
     * never refuses a request for a reason nothing is counting.
     */
    usageLedger?: WorkBuddyUsageLedger;
    fetchFn?: typeof fetch;
    attachments?: AttachmentImageReader;
    /** Live catalog loader seam; defaults to the gateway `/v3/config` call. */
    loadCatalog?: (credentials: WorkBuddyCredentials) => Promise<WorkBuddyModelEntry[]>;
    /**
     * Multi-account pool this adapter rotates through.
     *
     * Absent leaves the line on its single-credential path, which is what the
     * headless tests and any caller that predates the pool use.
     */
    accountPool?: WorkBuddyAccountPool;
}
export declare class WorkBuddyAdapter extends LlmAdapter {
    private readonly store;
    private readonly modelSettings;
    private readonly preferences?;
    private readonly options;
    /** Null keeps the pre-pool single-credential path. */
    private readonly accountPool;
    constructor(store?: FileCredentialStore, modelSettings?: FileModelSettingsStore, preferences?: WorkBuddyPreferenceStore | undefined, options?: WorkBuddyAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    /**
     * Request version the harness should hand this route for one image.
     *
     * This is the other half of the request image budget and it has to come from
     * the same place: the shared kernel decides the target (long edge 1024,
     * 256 KiB per image) and the shared budget decides what still fits, so a
     * mapper cannot ask for a target the harness does not produce, and cannot
     * send an image the kernel already paid to downscale. Answering undefined
     * here used to mean send-as-stored while the mapper applied its own private
     * 12 MB ceiling, which is exactly the drift this pairing removes.
     */
    imageRequestTarget(_provider: string, _model: string, image: ImageAttachmentRef): {
        width: number;
        height: number;
        maxBytes: number;
    };
    private settings;
    private credentials;
    /**
     * Catalog for the picker: the live gateway listing when reachable, the
     * shipped table otherwise.
     *
     * The gateway is the authority on capabilities, so its answer replaces the
     * fallback rather than merging with it — a model whose context window changed
     * upstream must not keep a stale local value.
     */
    private catalog;
    /**
     * Models the picker may offer.
     *
     * The catalog is filtered by the account's own region: asking a region for a
     * model it does not serve answers 400 `code 11102`, so offering one would
     * hand the user a model that cannot work.
     */
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, modelId: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
    /**
     * Effort this request should carry, or `undefined` to send none.
     *
     * Order: the caller's explicit choice, then the user's configured level, then
     * the level the gateway catalog declares for this model. The last step
     * matters because the endpoint returns an **empty `reasoning_content`** when
     * no `reasoning_effort` is present, even for a reasoning-only model: measured
     * on `deepseek-v4.1-flash`, the same prompt yields 0 reasoning characters
     * with no field and 130-215 with one. Omitting it therefore silently drops
     * the model's thinking instead of letting the provider pick, so the catalog's
     * own default (which is what the official CLI sends) is materialized here.
     *
     * A candidate the model does not accept is discarded rather than sent, since
     * the endpoint rejects an unsupported level with `code 11150`.
     */
    /**
     * Accounts the LOCAL guardrails refuse for this model right now.
     *
     * Reads only numbers this plugin already owns — the billing snapshot's
     * remaining credits and this line's own token counters — so it never becomes a
     * second, disagreeing source of truth about the upstream allowance.
     */
    private guardrailBlockedAccounts;
    private effortFor;
    private requestStream;
    /**
     * Re-read the stored credential, for a token another process may have written.
     *
     * The desktop app and any sibling plugin share this directory, and a token
     * written there is already the newest one available: refreshing over it would
     * rotate the account's refresh token out from under whoever signed in last.
     * A failed read answers null — it is a fallback, not a verdict.
     */
    private rereadCredential;
    /**
     * Count this request's billed tokens off its usage frame.
     *
     * Both protocols send exactly one usage frame at the end; the cache counts are
     * added back because the aggregate the surfaces report excludes them, so a
     * cached turn would otherwise be recorded as almost free.
     */
    private countedChunks;
    /**
     * Read one SSE body into chunks, protocol-agnostically.
     *
     * Bytes on the wire are the liveness signal: a heartbeat or status frame that
     * produces no displayable chunk still proves the connection is alive, so the
     * watchdog timer is reset at the transport layer, not at the parser.
     */
    private drainStream;
}
/**
 * The failure a 11140 is reported as.
 *
 * Account-scoped, so it is classified apart from every model-scoped refusal: the
 * message says the ACCOUNT is barred (not that a model is unavailable, not that
 * a quota window is full), because the fix is a different account or a release
 * from the service, and no retry can help.
 */
export declare function accountRestrictedFailure(detail: string, status: number): LlmError;
/**
 * Map one failed HTTP response onto a DSH failure.
 *
 * The subscription reports its own conditions inside a JSON `code` while the
 * status line stays generic, so the body is read for the specific cases the
 * status alone cannot express — notably the quota signal, whose message carries
 * the instant the allowance resets.
 */
export declare function classifyFailure(status: number, detail: string, headers?: Headers): LlmError;
/**
 * The reset instant a quota refusal names, as a delay from now.
 *
 * A 24h allowance that is exhausted answers 429 / `code 6004` with the wall
 * clock it lifts — but only in the MESSAGE, never in a header, and in two
 * realm-specific wordings (measured: intl "… resets at 2026-09-20 10:50:48
 * UTC+8", cn "… 将在 2026-10-09 14:44:59 UTC+8 重置"). Reading the status alone
 * therefore loses the only fact that says how long the account is out, and the
 * pool parks a 24-hour limit for five minutes before trying it again.
 *
 * Deliberately tolerant, in the same direction as their gateway: an unparseable
 * body yields `undefined` (callers keep their default cooldown) rather than an
 * error, because this runs on a failure path. An absent `UTC±h` marker means
 * UTC, which is how the sibling implementation reads it too.
 */
export declare function readRateLimitReset(detail: string, now?: number): number | undefined;
/** Read the subscription's own numeric error code out of a response body. */
export declare function readErrorCode(detail: string): number | null;
export { PROVIDER_ID, PROVIDER_NAME };
//# sourceMappingURL=adapter.d.ts.map