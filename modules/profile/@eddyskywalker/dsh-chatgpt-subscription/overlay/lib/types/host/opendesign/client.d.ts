/**
 * Transport for the OpenDesign link gateway. Transport only: no account or
 * retry policy lives here (see `adapter.ts`).
 *
 * - `POST {baseURL}/chat/completions` — the chat endpoint this line speaks
 * - `GET  {baseURL}/models` — the key's live catalog; also the auth probe,
 *   because listing costs no credits while a token of chat does
 *
 * The base URL is the OpenAI spelling and already ends in `/v1`
 * (src/host/opendesign/types.ts records how that was verified), so paths append
 * literally.
 *
 * @module dsh-chatgpt-subscription/opendesign-client
 */
import { type OpenDesignDiscoveredModel } from './types.ts';
import type { OpenDesignCodingPlanDto } from '../../shared/opendesign-contracts.ts';
export interface OpenDesignHttpResult {
    status: number;
    ok: boolean;
    json: unknown;
    text: string;
}
/** Combine a caller signal with a timeout signal. */
export declare function withTimeout(signal: AbortSignal | undefined, timeoutMs: number | undefined): AbortSignal | undefined;
/** Strip a trailing slash so paths can be appended literally. */
export declare function trimBase(baseURL: string): string;
/** The gateway's chat-completions endpoint for one base URL. */
export declare function chatURL(baseURL: string): string;
/** The gateway's catalog endpoint for one base URL. */
export declare function modelsURL(baseURL: string): string;
export declare function isRecord(value: unknown): value is Record<string, unknown>;
/** Send one JSON request and decode whatever comes back; never throws for HTTP errors. */
export declare function sendJSON(fetchFn: typeof fetch, url: string, { method, apiKey, body, signal, timeoutMs, headers, }?: {
    method?: string;
    apiKey?: string;
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    headers?: Record<string, string>;
}): Promise<OpenDesignHttpResult>;
/** Open a streaming chat completion and hand back the live response. */
export declare function openChatStream({ fetchFn, baseURL, apiKey, body, signal, headers, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    body: unknown;
    signal?: AbortSignal;
    headers?: Record<string, string>;
}): Promise<Response>;
/** The gateway's own one-line explanation, when it sent one. */
export declare function firstMessage(envelope: unknown): string;
/**
 * The live catalog one key may list.
 *
 * Returns ids plus whatever metadata the listing published, or null on any
 * failure — a refused or unreachable gateway is a fact the caller reports, not
 * an exception the route drops.
 */
export declare function fetchGatewayCatalog({ fetchFn, baseURL, apiKey, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<{
    ids: string[];
    catalog: Record<string, OpenDesignDiscoveredModel>;
} | null>;
/**
 * One id compared without its separators.
 *
 * The AMR control-plane catalog spells ids `public_model_deepseek_v4_1_flash`
 * (the open-source daemon normalizes the same spellings at its boundary), while
 * the link gateway and this line's table use `deepseek-v4.1-flash`. Comparing
 * alphanumerics only maps one onto the other without a per-model translation
 * table that would rot the moment a model is added.
 */
export declare function canonicalModelKey(id: string): string;
/**
 * The control-plane catalog: the AMR-side listing, which DOES carry metadata.
 *
 * `GET {amr}/models` with a control key (the open-source daemon reads the same
 * catalog through `vela model list --all --format json`, whose items carry
 * `metadata.contextWindowTokens`). Ids are normalized onto the known wire ids
 * with {@link canonicalModelKey}; an id the line does not know is kept as the
 * slug it arrived as, never dropped.
 *
 * A runtime key is not accepted here (the console's control-plane surfaces
 * reject it), so this is an OAuth-account capability; the gateway listing stays
 * the path for a pasted key.
 */
export declare function fetchControlPlaneCatalog({ fetchFn, controlKey, apiBase, knownIds, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    controlKey: string;
    apiBase?: string;
    knownIds?: readonly string[];
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<{
    ids: string[];
    catalog: Record<string, OpenDesignDiscoveredModel>;
} | null>;
/**
 * Verify one key with the free catalog read.
 *
 * A chat probe would spend credits to learn the same thing, so the probe is the
 * listing: 200 proves the key works (and how many models it sees), 401/403
 * proves it does not, and anything else is reported as the gateway sent it.
 */
export declare function testApiKey({ fetchFn, baseURL, apiKey, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<{
    authorized: boolean;
    ms: number;
    error: string;
    modelCount: number;
}>;
/** One wallet reading: the balance string as served, or the refusal as data. */
export interface OpenDesignWalletBalance {
    ok: boolean;
    /** USD balance, exactly as the service strings it (e.g. "12.34"). */
    balanceUsd: string | null;
    /** ISO instant the service stamped on the reading, when it sent one. */
    updatedAt: string | null;
    error: string;
}
/**
 * Read one OAuth account's wallet balance with its control key.
 *
 * Wire shape from the open-source daemon's reader
 * (apps/daemon/src/integrations/vela-wallet.ts, nexu-io/open-design): the
 * balance is a STRING matching /^\d+(?:\.\d+)?$/ — a number-shaped field of
 * any other type is not a balance. A refusal is reported as data, never thrown:
 * the card shows it beside controls that keep working without it. Billing reads
 * are display-only upstream too (OPEND-3553 in the same repo): a wallet 401/403
 * says nothing about the chat credential, so it must never mark the account.
 */
export declare function fetchWalletBalance({ fetchFn, controlKey, apiBase, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    controlKey: string;
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignWalletBalance>;
/**
 * One account's plan and credit state, as `/billing/summary` states it.
 *
 * Balance strings keep the service's own spelling. `plan` is the paid tier
 * (`go` / `plus` / `pro` / `max`) and is the only field that answers "which
 * subscription is this"; `/me.plan` answers `free` even for an active paid
 * account and is deliberately not used as a tier.
 */
export interface OpenDesignBillingSummary {
    plan: string;
    /** `active`, `trialing`, `canceled`, ... as served. */
    status: string;
    entitlementStatus: string;
    billingInterval: string;
    periodStart: string | null;
    periodEnd: string | null;
    /** Credits the subscription grants and has left, in integer credits. */
    subscriptionCredits: string | null;
    /** Purchased top-up credits left. */
    rechargeCredits: string | null;
    totalAvailableCredits: string | null;
    subscriptionCreditsUsd: string | null;
    rechargeCreditsUsd: string | null;
    totalAvailableCreditsUsd: string | null;
    totalConsumedUsd: string | null;
    todayConsumedUsd: string | null;
    /** How many spent requests the service counted (a diagnostic, not a quota). */
    usageCount: number | null;
    /** ISO instant the service stamped on the summary. */
    updatedAt: string | null;
}
/** One billing read: the parsed summary, or the refusal as data. */
export interface OpenDesignBillingRead {
    ok: boolean;
    billing: OpenDesignBillingSummary | null;
    error: string;
}
/**
 * Read one OAuth account's plan and credits with its control key.
 *
 * The summary is display data: a refusal is returned as data, never thrown, and
 * must never mark the account (billing 401/403 is display-only upstream —
 * OPEND-3553 — exactly like the wallet read). A summary with no
 * `membershipTier` is not treated as a plan: "the tier is unknown" and "the plan
 * is free" are different statements.
 */
export declare function fetchBillingSummary({ fetchFn, controlKey, apiBase, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    controlKey: string;
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignBillingRead>;
/**
 * The Design Plan's two DTOs are DEFINED beside this line's other wire contracts
 * (src/shared/opendesign-contracts.ts) and re-exported here.
 *
 * The card in the browser reads the same objects, so the declaration has to live
 * where both halves of the plugin can reach it. A `import type` from the shared
 * file back into the host would point the client's type-check program at host
 * sources; re-exporting the other way round keeps the direction of every existing
 * import (host → shared) intact and still lets a host-side caller import the DTO
 * from the module that produced it.
 */
export type { OpenDesignCodingPlanDto, OpenDesignCodingPlanWindowDto } from '../../shared/opendesign-contracts.ts';
/** One workspace lookup: the id a coding-plan read is addressed by, or why not. */
export interface OpenDesignWorkspaceIdRead {
    ok: boolean;
    /** The workspace id to address; null whenever the lookup did not land on one. */
    id: string | null;
    /** Why no id was read; the empty string on success. */
    error: string;
}
/**
 * Read the workspace id the coding-plan endpoint is addressed by.
 *
 * TWO READS, in this order, because the console itself does not use one:
 *
 * 1. `GET {amr}/workspaces/current` — the workspace this account is on right now,
 *    the object the console's own switcher starts from. The id is read from
 *    `activeWorkspaceId`, then `workspaceId`, then `id`, then the same keys under
 *    a nested `workspace`, then the same order again under a `data` wrapper.
 * 2. Only when that states NO id, `GET {amr}/workspaces` — the listing, which
 *    answers what the account could switch to rather than where it is. Its
 *    first entry with an id wins, and every wrapper shape it has been seen in is
 *    accepted (bare array, `{ workspaces }`, `{ items }`, `{ data }`,
 *    `{ data: { items | workspaces } }`).
 *
 * The listing used to be the ONLY read here, and on a live account it answered
 * 200 with a body whose entries carried no id: the lookup must therefore say
 * WHICH endpoint failed and what it looked like, or the next attempt is blind.
 * A failure reports the endpoint, its HTTP status (or the transport error) and a
 * keys-only shape summary; no value and no id ever appears in it.
 *
 * Pure data in, data out: a refusal, a timeout or a malformed body is returned as
 * `error`, never thrown, and a transport failure on the first read does not stop
 * the second from answering. The caller composes the result into the account
 * reading, so one unreadable surface cannot take the whole quota read down.
 *
 * @param options.fetchFn - Injected fetch (tests never reach the network).
 * @param options.controlKey - The OAuth account's `vela_ctrl_…` key.
 * @param options.apiBase - Control-plane base; overridable for a deployment.
 * @param options.signal - Caller cancellation.
 * @param options.timeoutMs - Per-request budget.
 * @returns The id, or the reason neither endpoint stated one.
 */
export declare function fetchWorkspaceId({ fetchFn, controlKey, apiBase, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    controlKey: string;
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignWorkspaceIdRead>;
/**
 * Read one account's Design Plan allowance.
 *
 * This is the line's REAL quota surface — the 5-hour and 7-day windows the
 * console draws as "剩余 90% / 81%" — and it is the only endpoint that states a
 * bounded window at all: `/billing/summary` states credits and a tier, never a
 * rolling allowance.
 *
 * `GET {amr}/workspaces/{id}/billing/coding-plan-usage`, always the same URL with
 * the same `x-vela-workspace-id`, tried once per credential SHAPE (see
 * {@link codingPlanAttempts}). The retry rule is the important half: only
 * `401` / `403` — "these credentials are not accepted" — moves on to the next
 * shape, because that is the only verdict a different key could change. A `404` or
 * a `500`, and in particular `coding_plan_configuration_unavailable`, is the
 * endpoint's own verdict about the WORKSPACE, so it stops the search and travels
 * out verbatim.
 *
 * Exhausting every shape yields one sentence a user can act on: the last refusal
 * plus the shapes that were tried. A success carries NO trace of which credential
 * worked — the shape of a credential is not the card's business.
 *
 * It never throws and never fills a window nobody measured.
 *
 * @param options.fetchFn - Injected fetch.
 * @param options.controlKey - The account's `vela_ctrl_…` key.
 * @param options.runtimeKey - The account's `sk-amr-…` key; `''` skips the two
 *   shapes that need one.
 * @param options.workspaceId - From {@link fetchWorkspaceId}.
 * @param options.apiBase - Control-plane base.
 * @param options.signal - Caller cancellation.
 * @param options.timeoutMs - Per-request budget.
 * @returns The plan, or the reason every shape it knew failed.
 */
export declare function fetchCodingPlanUsage({ fetchFn, controlKey, runtimeKey, workspaceId, apiBase, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    controlKey: string;
    runtimeKey: string;
    workspaceId: string;
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignCodingPlanDto>;
//# sourceMappingURL=client.d.ts.map