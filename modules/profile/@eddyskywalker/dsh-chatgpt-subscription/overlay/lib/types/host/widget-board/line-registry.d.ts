/**
 * The line registry: one entry per subscription line, and the two halves of a
 * card answered from different authorities.
 *
 * WHY THE SPLIT
 *
 * - ACCOUNTS travel through the pools, in process. Every line's pool already
 *   speaks the same three methods (listAccounts / setPrimary / setStrategy) and
 *   hands back the same row DTO, so ONE generic adapter covers all of them — no
 *   HTTP, no per-line code, and no second implementation of eligibility,
 *   cooldowns or the rotation strategy. The line → pool mapping is injected by
 *   src/index.ts, where every pool is in scope; nothing here imports a concrete
 *   pool class, so a new line is a wiring change, not a change to this module.
 *
 * - QUOTA travels over LOOPBACK HTTP, through the line's own status route. Each
 *   line's route already normalizes its provider payload into its own DTO and
 *   owns the cache, the refresh flight and the error reporting for it. Reading
 *   the provider directly from here would be a second reader of the same
 *   upstream, free to drift from the one the settings card shows. The loopback
 *   call needs no credential: these are the very same GET /status requests this
 *   plugin's own settings page makes.
 *
 * A read is therefore two independent tasks in parallel, and NEITHER can take
 * the other down: a pool file that will not decrypt still leaves the card with
 * its quota, and a line whose route is unreachable still leaves it with its
 * accounts.
 *
 * - PER-ACCOUNT QUOTA is the third, OPTIONAL half, and the one neither of the
 *   other two can answer: a pool row carries a snapshot only for the account
 *   that was actually read, so on a two-account line the second row has nothing
 *   to draw. A line that opts in hands over a reader
 *   ({@link LINE_ACCOUNT_QUOTA_READERS}) which — given ONE account's credential —
 *   asks that line's own client for that account's own numbers. The reader is
 *   INJECTED, never imported: each one needs a concrete line client, and this
 *   module imports no line at all. A line with no reader behaves exactly as
 *   before, which is why every line that does not opt in is untouched.
 *
 *   The opt-in half is bounded FOUR ways, because it is the only part of a read
 *   that spends upstream requests per ACCOUNT: one budget for one account
 *   ({@link LINE_ACCOUNT_QUOTA_TIMEOUT_MS}), ONE budget for the whole per-account
 *   stage ({@link LINE_ACCOUNT_QUOTA_WHOLE_BUDGET_MS}), a cache per (line,
 *   account) so a card polling every 60 s does not become a poll of the upstream
 *   ({@link LINE_ACCOUNT_QUOTA_CACHE_MS} — with a much shorter TTL for a failed
 *   entry, {@link LINE_ACCOUNT_QUOTA_FAILURE_CACHE_MS}, so a recovered account
 *   comes back on the next poll), a small concurrency gate
 *   ({@link LINE_ACCOUNT_QUOTA_CONCURRENCY}), and a cap on how many accounts one
 *   read spends a request on at all ({@link LINE_ACCOUNT_QUOTA_MAX_ACCOUNTS}).
 *   Every failure is absorbed on the ONE row it belongs to: a reader that
 *   throws, times out or answers null leaves that row unread and touches nothing
 *   else — no other row, no other line, and never the card's error field.
 *
 * EVERY failure is bounded, and the bound does NOT grow with the account count:
 * the two halves a card reads are bounded by the HTTP budget (5 s,
 * {@link LINE_HTTP_TIMEOUT_MS}), and the per-account stage is bounded by ITS OWN
 * budget (6 s, {@link LINE_ACCOUNT_QUOTA_WHOLE_BUDGET_MS}) rather than by
 * ceil(accounts / concurrency) × 5 s — so six accounts whose readers all hang
 * answer in 6 s instead of 15 s, and a board of such cards is not a board that
 * hangs. A row the whole stage did not reach is not a failure: it stays blank
 * and is tried again on the next read, because the cache is per account.
 */
import type { AccountRotationStrategy, PoolAccountSummaryDto } from '../../shared/account-pool-contracts.ts';
import type { LineCardData } from './line-contracts.ts';
import { type LineAccountQuotaReading, type LineQuotaFacts } from './line-quota.ts';
/**
 * How long one line's HTTP read may take, in milliseconds.
 *
 * A board data source is read while a card paints, so this is a ceiling rather
 * than a target: every one of these routes answers from a local cache in
 * milliseconds, and five seconds is the point at which "slow" has already
 * become "broken" for the user watching an empty card.
 */
export declare const LINE_HTTP_TIMEOUT_MS = 5000;
/**
 * How long ONE account's extra quota read may take, in milliseconds.
 *
 * Equal to the card's own HTTP budget rather than shorter. It was three seconds
 * first, on the theory that a warm route answers in milliseconds; MEASURED
 * against a live Qoder endpoint, the same read took 107 ms, 573 ms, 1254 ms —
 * and twice over three seconds on a cold process. With the failure cache below,
 * a budget that tight converts "the first card after a restart" into "a blank
 * row for the next quarter of a minute", which is a worse answer than waiting
 * two extra seconds once. Five seconds also cannot lengthen a card: the rows are
 * read two at a time, so a two-account line still answers inside one budget.
 *
 * The same budget covers the credential lookup and the upstream call together —
 * it is one deadline for one row, not one per step.
 */
export declare const LINE_ACCOUNT_QUOTA_TIMEOUT_MS = 5000;
/**
 * How long one SUCCESSFUL (line, account) reading is reused, in milliseconds.
 *
 * The board re-reads a card every 60 seconds, and there are two rows on the
 * lines this exists for. Without a cache every poll would be two upstream
 * requests per account — the quota endpoint is a personal, undocumented one, and
 * hammering it on a timer is how an account gets rate-limited by its own card.
 * Sixty seconds is therefore a FLOOR: a reading is never reused for less.
 */
export declare const LINE_ACCOUNT_QUOTA_CACHE_MS = 60000;
/**
 * How long a FAILED (line, account) reading is reused, in milliseconds.
 *
 * Deliberately NOT the same TTL as a success, because the two entries are
 * remembered for opposite reasons:
 *
 * - a success is cached to stop the board from polling the upstream, so its TTL
 *   is the poll interval;
 * - a failure is cached to stop a broken account from being retried on every
 *   tick — but every minute it lasts is also a minute of a row that HAS numbers
 *   available and is not showing them (a transient timeout, an upstream blip, a
 *   credential that just got renewed). Fifteen seconds bounds that cost: a
 *   failure is retried about four times a minute, which is far below anything
 *   the upstream would notice, and a recovered account is back on the card on
 *   the very next poll instead of the one after it.
 *
 * Both entries are remembered rather than dropped: forgetting a failure would
 * turn one dead account into one upstream request per card read.
 */
export declare const LINE_ACCOUNT_QUOTA_FAILURE_CACHE_MS = 15000;
/**
 * How many per-account quota reads one registry may have in flight at once.
 *
 * Two, so a single card read (one per row) is sequential at worst on the lines
 * that exist today, while a board showing two cards of the same line still
 * cannot fan out into a burst of upstream requests.
 */
export declare const LINE_ACCOUNT_QUOTA_CONCURRENCY = 2;
/**
 * How long the WHOLE per-account stage of ONE card read may take, in
 * milliseconds.
 *
 * Not about one account: this is the ceiling on everything a card waits for while
 * it asks each row's own upstream. The per-account budget above bounds one ROW,
 * and on its own it composes badly — rows are read two at a time, so N accounts
 * cost ceil(N / 2) × 5 s in the worst case, which is 15 s on six accounts and
 * grows without limit. That is the number this constant removes: six accounts
 * whose readers all hang now answer in six seconds rather than fifteen, and the
 * same six seconds covers sixty accounts.
 *
 * Why 6 s and not 5: one account must still be able to spend its FULL
 * per-account budget — the credential lookup and the upstream call share that
 * deadline, and a cold upstream has been measured over three seconds twice — so a
 * stage shorter than the row budget would silently turn every cold first read
 * into a blank row. The extra second is what lets the first pair of a
 * two-account line finish, failure path included, before the stage closes.
 *
 * Running out is NOT an error. Rows that answered before the deadline keep their
 * numbers; rows that did not stay UNREAD — `usedPercent: null`, no window list,
 * and no entry in the card's `error` field. The next read (the board's 60 s poll,
 * or a manual refresh) tries them again, which works because the cache is keyed
 * per account and a row that never answered was never cached.
 */
export declare const LINE_ACCOUNT_QUOTA_WHOLE_BUDGET_MS = 6000;
/**
 * How many accounts ONE read may spend a per-account request on.
 *
 * The stage budget above bounds the TIME; this bounds the WORK. A line with three
 * hundred pooled accounts would otherwise open a hundred and fifty credential
 * lookups and upstream quota requests per card read — each one billed to a
 * personal, undocumented endpoint — and the rows past the first few could never be
 * reached before the budget expired anyway. Reading eight and leaving the rest
 * unread is the honest version of that: the extra rows stay blank instead of
 * queueing behind a deadline they cannot meet.
 *
 * WHICH eight, when there are more: primary first, then most recently used
 * ({@link PoolAccountSummaryDto.lastUsedAt} descending, pool order on ties), so
 * the cap spends the card's requests on the rows a reader is most likely looking
 * at. A rotation moves that window on the next read.
 */
export declare const LINE_ACCOUNT_QUOTA_MAX_ACCOUNTS = 8;
/**
 * One line, as this registry reads it.
 *
 * A definition carries no service: the pool arrives through the injected
 * mapping and the routes are addressed by path, which is what lets one module
 * describe eleven lines without importing eleven implementations.
 */
export interface LineDefinition {
    /** Line id a card names, e.g. `codex`. Also the pool mapping's key. */
    id: string;
    /** Display name, e.g. `ChatGPT`. */
    label: string;
    /** The line's own status route, e.g. `/claude/api/status`. */
    statusPath: string;
    /**
     * The line's own quota-refresh route, POSTed before the status route is read
     * again. Null for a line whose status read is already authoritative.
     */
    refreshPath: string | null;
    /** The line's payload → shape C's quota half. */
    normalize(status: unknown): LineQuotaFacts;
}
/**
 * Every line this plugin can serve a card for.
 *
 * The routes are the lines' own, verbatim: this module is not allowed to invent
 * a prefix, because a prefix is what a line owns.
 */
export declare const LINE_DEFINITIONS: readonly LineDefinition[];
/**
 * What one line's client is handed to read ONE account's quota.
 *
 * @see LineAccountQuotaClient for why this is an object rather than a bare
 *   `fetch`: the account id is not bookkeeping, it is half of the question.
 */
export interface LineAccountQuotaContext {
    /**
     * The pool account this reading is for.
     *
     * Load-bearing, not decoration: a line remembers a quota snapshot against the
     * account it was read for, so a reader that cannot name the account has its
     * snapshot stored under no key at all — and the NEXT account's read is then
     * answered from the previous account's cache with the previous account's
     * numbers. That is exactly the failure this whole hook exists to fix.
     */
    accountId: string;
    /**
     * The HTTP client for this one read.
     *
     * It already carries the row's deadline as its `signal`, so a client that
     * honours `signal` is cancelled by the budget rather than merely abandoned.
     * The reader must not replace it with a longer-lived one.
     */
    fetchFn: typeof fetch;
}
/**
 * One line's quota client, as the composition hands it over.
 *
 * The payload is the line's OWN DTO, `unknown` here on purpose: this module
 * reads no line's types, and the pure mapping from that DTO to
 * {@link LineAccountQuotaReading} lives beside the normalizers in
 * `line-quota.ts` ({@link LINE_ACCOUNT_QUOTA_READERS} names which one applies).
 *
 * @param credentials - This account's credential, from the pool kernel.
 * @param context - Which account, and the client to read it with.
 * @returns The line's raw quota payload; null when the line measured nothing.
 */
export type LineAccountQuotaClient = (credentials: unknown, context: {
    fetchFn: typeof fetch;
    accountId: string;
}) => Promise<unknown>;
/**
 * One line's per-account quota reader: credentials in, the row's two facts out.
 *
 * @param credentials - This account's credential, from the pool kernel. Never a
 *   credential this module chose a different account for: the row and the
 *   reading must describe the same account.
 * @param context - Which account, and the client to read it with.
 * @returns The reading, or null when this account's quota was not measurable.
 */
export type LineAccountQuotaReader = (credentials: unknown, context: LineAccountQuotaContext) => Promise<LineAccountQuotaReading | null>;
/**
 * A line's reader, once its client is known.
 *
 * A factory rather than a plain function so the assembly of "which bucket /
 * which window" stays HERE while "how to reach that line's upstream" stays in
 * the composition: {@link createAccountQuotaReaders} hands the client in, and a
 * line whose client was not injected simply produces no reader at all.
 */
export type LineAccountQuotaReaderFactory = (client: LineAccountQuotaClient) => LineAccountQuotaReader;
/**
 * THE per-account quota hook table: line id → how that line's readings are made.
 *
 * Keying it by line id is the whole point: a card names a line, a row names an
 * account, and a line with no entry here keeps EXACTLY the behaviour it had
 * before this table existed. That is not a fallback nobody exercised — it is the
 * default for nine of the eleven lines.
 *
 * Nothing in this table imports a line. Each entry needs that line's client and
 * receives it ({@link LineAccountQuotaClient}); a future line adds one entry
 * here plus one injected client, and no other module has to learn about it.
 *
 * What justified the two entries:
 *
 * - `qoder` — the line's `quota/usage` snapshot states absolute buckets, not a
 *   percentage; {@link qoderAccountQuotaReading} derives a share only when a
 *   bucket bounded it (total > 0) AND stated what was used. No bounded bucket,
 *   no bar.
 * - `minimax-code` — the Token Plan states a 5-hour (`interval`) and a weekly
 *   window; the row draws the 5-hour one, because that is the tightest limit the
 *   plan has ({@link minimaxAccountQuotaReading}). The weekly window is never
 *   substituted for it.
 */
export declare const LINE_ACCOUNT_QUOTA_READERS: Readonly<Record<string, LineAccountQuotaReaderFactory | undefined>>;
/**
 * The readers in force, built from the clients the composition injected.
 *
 * A line whose client was not injected gets NO reader, which is what keeps the
 * hook optional in practice and not merely on paper: a composition that hands
 * over none of these reads every card exactly as it did before.
 *
 * @param clients - Line id → that line's quota client. Omitted or partial is the
 *   normal case, not an error.
 * @returns Line id → the reader for it; lines without both halves are absent.
 */
export declare function createAccountQuotaReaders(clients: Readonly<Record<string, LineAccountQuotaClient | undefined>> | undefined): Readonly<Record<string, LineAccountQuotaReader | undefined>>;
/**
 * The part of a pool this registry drives.
 *
 * All three methods are the shared pool kernel's own, which is why the pool
 * mapping can be one generic adapter instead of eleven: the row DTO is shared
 * and the three calls are shared.
 */
export interface LineAccountSource {
    listAccounts(): Promise<PoolAccountSummaryDto[]>;
    setPrimary(accountId: string): Promise<void>;
    setStrategy(strategy: AccountRotationStrategy): Promise<void>;
    /**
     * The whole pool document, for the two facts a list of rows cannot state:
     * the ACTIVE account (a pool may have none yet) and the rotation strategy.
     *
     * Optional because not every line exposes it; when it is absent the strategy
     * is reported as the pool's own default and the active account is the primary
     * row, which is what a sequential pool resolves to anyway.
     */
    read?(): Promise<unknown>;
    /**
     * One NAMED account's credential, renewed if it is about to expire.
     *
     * This is the shared pool kernel's own `getFreshCredential`, narrowed to what
     * a quota read needs. It is the right method rather than the routing one for
     * the reason the kernel already documents: reading a quota is not serving a
     * request, so it addresses an account by id, ignores cooldowns and the pin,
     * and writes no rotation bookkeeping — switching accounts, spending the
     * rotation state or promoting a row is explicitly NOT something a card may do
     * behind the user's back.
     *
     * Optional: absent on a source that cannot hand a credential over, and a line
     * whose source does not have it simply gets no per-account reading.
     *
     * A refresh here is the pool's own single-flight renewal, and it is the one
     * write this hook can cause — the same write the settings card's quota read
     * causes on the same method. This module writes no credential file of its own.
     */
    getFreshCredential?(accountId: string, fetchFn?: typeof fetch): Promise<unknown>;
}
/** What {@link createLineRegistry} is handed. */
export interface LineRegistryOptions {
    /** This host's own origin, resolved lazily so a not-yet-bound port is not fatal at load. */
    origin(): string;
    /** Line id → the pool to drive. A line with no entry is reported uninstalled. */
    pools: Readonly<Record<string, LineAccountSource | undefined>>;
    /** Test seam: the HTTP client. Defaults to the global fetch. */
    fetchFn?: typeof fetch;
    /** Test seam: the whole-read budget in milliseconds. */
    timeoutMs?: number;
    /**
     * Line id → that line's quota client, for the lines that opt in to a
     * per-account reading.
     *
     * Injected rather than imported so this module stays free of every line's
     * implementation (and of the process-wide caches those modules keep): the
     * composition already holds all of them, because it is where the pools are
     * wired. A line with no client here — which is nine of eleven today — keeps
     * the behaviour it had before this option existed.
     */
    accountQuotaClients?: Readonly<Record<string, LineAccountQuotaClient | undefined>>;
    /** Test seam: how long one SUCCESSFUL (line, account) reading is reused. */
    accountQuotaCacheMs?: number;
    /** Test seam: how long a FAILED (line, account) reading is reused. */
    accountQuotaFailureCacheMs?: number;
    /** Test seam: one account's own read budget in milliseconds. */
    accountQuotaTimeoutMs?: number;
    /**
     * Test seam: the budget for the WHOLE per-account stage in milliseconds,
     * which is what bounds the card rather than any one row.
     */
    accountQuotaWholeBudgetMs?: number;
    /** Test seam: how many accounts one read may spend a request on. */
    accountQuotaMaxAccounts?: number;
    /** Test seam: the lines to serve. Defaults to {@link LINE_DEFINITIONS}. */
    definitions?: readonly LineDefinition[];
}
/** The registry a card reads through. */
export interface LineRegistry {
    /** Every line this registry serves, in display order. */
    readonly definitions: readonly LineDefinition[];
    /** The ids {@link LineRegistry.read} accepts. */
    ids(): string[];
    /** Read one line's card. Throws for an unknown line. */
    read(line: string, signal?: AbortSignal): Promise<LineCardData>;
    /** POST the line's own refresh route, then read its card. */
    refresh(line: string, signal?: AbortSignal): Promise<LineCardData>;
    /** Pin one of the line's pooled accounts, then read its card. */
    switchAccount(line: string, accountId: string, signal?: AbortSignal): Promise<LineCardData>;
    /** Change the line's rotation strategy, then read its card. */
    changeStrategy(line: string, strategy: string, signal?: AbortSignal): Promise<LineCardData>;
}
/**
 * Build a registry over the injected line → pool mapping.
 *
 * @param options - The mapping, the origin and the seams.
 * @returns The registry.
 */
export declare function createLineRegistry(options: LineRegistryOptions): LineRegistry;
/**
 * The line a card names, from its props.
 *
 * @param props - The card's props.
 * @returns The line id.
 */
export declare function lineOfProps(props: unknown): string;
//# sourceMappingURL=line-registry.d.ts.map