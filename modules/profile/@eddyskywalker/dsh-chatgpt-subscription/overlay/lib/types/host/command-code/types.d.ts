/**
 * Static facts about the Command Code provider API.
 *
 * Command Code publishes two surfaces this plugin uses:
 *
 * - the **provider API** (`https://api.commandcode.ai/provider/v1`) which is an
 *   OpenAI-compatible `/chat/completions` endpoint, an Anthropic-compatible
 *   `/messages` endpoint, and a public `/models` catalog; and
 * - the **alpha API** (`https://api.commandcode.ai/alpha/*`) the official CLI
 *   uses for account, billing, and usage facts.
 *
 * Model ids are served by exactly one of the two provider endpoints: Anthropic
 * models are rejected on `/chat/completions` and OpenAI-format models are
 * rejected on `/messages`, so the route is decided per model, not per request.
 * See https://commandcode.ai/blog/command-code-provider-api.
 */
import type { CommandCodeApiEnv, CommandCodeWire } from '../../shared/command-code-contracts.ts';
export declare const PROVIDER_ID = "command-code";
export declare const PROVIDER_NAME = "Command Code";
/** Browser sign-in page the CLI opens; it redirects back to our loopback server. */
export declare const STUDIO_PATH = "/studio/auth/cli";
/** Query parameter that carries the loopback callback URL to the studio page. */
export declare const STUDIO_CALLBACK_PARAM = "callback";
/** Studio client marker; mirrors the value the official CLI sends. */
export declare const STUDIO_CLIENT = "cli";
export declare const API_ENDPOINTS: Record<CommandCodeApiEnv, string>;
export declare const STUDIO_ENDPOINTS: Record<CommandCodeApiEnv, string>;
/** Provider API prefix; add `/chat/completions`, `/messages`, or `/models`. */
export declare const PROVIDER_API_PREFIX = "/provider/v1";
/** Account identity the CLI reads before doing anything authenticated. */
export declare const WHOAMI_PATH = "/alpha/whoami";
/** Credit balance for the signed-in account. */
export declare const BILLING_CREDITS_PATH = "/alpha/billing/credits";
/** Plan / subscription facts for the signed-in account. */
export declare const BILLING_SUBSCRIPTIONS_PATH = "/alpha/billing/subscriptions";
/** Rolling usage accounting for the signed-in account. */
export declare const USAGE_SUMMARY_PATH = "/alpha/usage/summary";
/** First loopback port tried for the browser callback; matches the official CLI. */
export declare const DEFAULT_CALLBACK_PORT = 5959;
/**
 * Consecutive ports probed when the default is taken.
 *
 * The CLI opens its own search at 5959, which {@link DEFAULT_CALLBACK_PORT}
 * keeps, so on an ordinary machine this line still lands on the port the CLI
 * would. The WIDTH is recovery budget, not compatibility: the studio is handed
 * whatever port this returns in the callback URL, so ports past the CLI's own
 * range were already reachable here before the window was widened, and starting
 * at the CLI default is what preserves the "behaves like the CLI" property if the
 * studio ever does pin an allowlist.
 *
 * The failure shape makes the width matter more than it does for a line that has
 * a manual flow to fall back to: exhausting this window is a thrown error and a
 * dead sign-in, not a downgrade. Windows (Hyper-V/WinNAT) reserves TCP port
 * ranges of no fixed width that change on every reboot — one host was measured
 * holding 277 consecutive ports — so a ten-port window is one reboot away from
 * failing outright and a wider one is not. 1024 matches the other two sign-in
 * lines here and still ends at 6983: clear of the privileged ports, clear of the
 * OS dynamic range, and walked one failed bind at a time (~0.35ms each), so the
 * worst case costs a fraction of a second once per sign-in.
 */
export declare const CALLBACK_PORT_ATTEMPTS = 1024;
export declare const CALLBACK_PATH = "/callback";
/** Page the studio's browser tab lands on after a successful POST; CLI-compatible. */
export declare const CALLBACK_COMPLETE_PATH = "/callback/complete";
/** How long a landed credential waits for the browser tab before login resolves. */
export declare const CALLBACK_LANDING_GRACE_MS = 10000;
/** Body cap the official callback server enforces. */
export declare const CALLBACK_MAX_BYTES = 10000;
/** Origins the studio signs in from; echoed back for the browser's CORS check. */
export declare const CALLBACK_ALLOWED_ORIGINS: readonly ["https://commandcode.ai", "https://staging.commandcode.ai", "http://localhost:3000"];
export declare const LOGIN_TIMEOUT_MS: number;
export declare const DISCOVERY_TIMEOUT_MS = 15000;
export declare const QUOTA_CACHE_TTL_MS: number;
export declare const CATALOG_CACHE_TTL_MS: number;
export declare const DEFAULT_MAX_TOKENS = 32768;
export declare const DEFAULT_CONTEXT_WINDOW = 128000;
/**
 * Idle ceiling for one streaming response before it is declared stalled.
 *
 * Strictly inside the transport's own 300 s stream timeout; see
 * `host/common/idle-watchdog.ts` for the measured basis.
 */
export declare const STREAM_IDLE_TIMEOUT_MS = 120000;
export declare const STREAM_IDLE_TIMEOUT_CODE = "LLM_STREAM_IDLE_TIMEOUT";
/**
 * Product identity for the provider API's `User-Agent`.
 *
 * The alpha routes are identified as the CLI (they are the CLI's own API); the
 * provider routes are ordinary model calls, so they carry this plugin's
 * attribution instead of impersonating a client it is not.
 */
export declare const PLUGIN_USER_AGENT = "dsh-chatgpt-subscription (+https://github.com/Aa728848/dsh-chatgpt-subscription)";
/** User-Agent the official CLI sends; the alpha API is friendlier to a known client. */
export declare const CLI_USER_AGENT = "command-code-cli";
/** Headers the alpha API accepts, mirroring the official CLI's vocabulary. */
export declare const HEADER_API_KEY = "authorization";
export declare const HEADER_CLI_VERSION = "x-command-code-cli-version";
export declare const HEADER_CLI_ENVIRONMENT = "x-command-code-cli-environment";
export declare const HEADER_PROJECT_SLUG = "x-command-code-project-slug";
export declare const HEADER_TASTE_LEARNING = "x-command-code-taste-learning";
export declare const HEADER_SESSION_ID = "x-command-code-session-id";
export declare const HEADER_OSS_PRIMARY_PROVIDER = "x-command-code-oss-primary-provider";
/** Official header that enforces Zero Data Retention (ZDR) routing. */
export declare const HEADER_ZDR = "x-cmd-zdr";
export declare const ENV_COMMAND_CODE_ZDR = "DSH_COMMAND_CODE_ZDR";
export declare const ENV_CMD_ZDR = "CMD_ZDR";
export declare function resolveApiEnv(raw?: string | undefined): CommandCodeApiEnv;
export declare function apiBaseUrl(env?: CommandCodeApiEnv): string;
export declare function studioBaseUrl(env?: CommandCodeApiEnv): string;
export declare function providerUrl(env?: CommandCodeApiEnv): string;
/**
 * Which provider endpoint serves a model id.
 *
 * The split the API enforces is Anthropic-format vs OpenAI-format, and the
 * Anthropic-served catalog is exactly the `claude-*` family. Everything else —
 * the open-weight models and the GPT models — is OpenAI Chat Completions.
 *
 * @param modelId - exact model id from the live catalog or a caller.
 * @returns the wire dialect to build the request for.
 */
export declare function wireForModel(modelId: string): CommandCodeWire;
/**
 * Wire one catalog entry says it is served on, when the catalog said so.
 *
 * The provider publishes `supported_endpoints` per model, and that is the
 * authority on which route answers for it. A model the catalog does not describe
 * returns undefined so the caller falls back to {@link wireForModel} instead of
 * being sent to a route nobody vouched for.
 */
export declare function wireForCatalogEntry(entry: {
    supportedEndpoints?: readonly string[];
}): CommandCodeWire | undefined;
/**
 * Reasoning levels one model advertises, in DSH's vocabulary.
 *
 * The registry is the authority: a model it describes but gives no
 * `reasoningEfforts` is a non-reasoning model, which is why that answers with an
 * empty list rather than a default level. A model the registry does not
 * describe declares nothing either — guessing from the family name is exactly
 * how `deepseek-v4-flash` got treated as a reasoner with image input when it is
 * text-only with a different effort set.
 *
 * One level is translated rather than copied. Command Code names the
 * "do not think" level `off`; DSH names the same level `none` (as the Kimi and
 * Anthropic lines here already do). Both spellings are accepted on the way in —
 * a stored selection or a session started elsewhere may carry either — but the
 * adapter only ever advertises `none`, so the picker shows the level DSH
 * understands.
 *
 * `off` is also what the CLI's `thinkingHook` keys on to send no reasoning
 * field at all, and the OpenAI-family wire has no such level, so
 * {@link wireReasoningEffort} drops it before the request is built rather than
 * transmitting a value the endpoint would reject.
 */
export declare function reasoningEffortsFor(modelId: string): string[];
/**
 * The level that means "think as little as possible" on this route.
 *
 * DSH's spelling, matching the Kimi and Claude lines. Kept as a constant
 * because three separate places compare against it — the catalog translation,
 * the wire filter below, and the Anthropic thinking budget.
 */
export declare const DISABLED_THINKING_EFFORT = "none";
/**
 * Whether one effort survives onto the provider wire.
 *
 * `none` is a real DSH level but not a Command Code one: it is expressed by
 * OMITTING the field, which is exactly what the official CLI does when its
 * effort is `off`. Every other level this route advertises passes through.
 */
export declare function wireReasoningEffort(effort: string | undefined | null): string | undefined;
/**
 * Accepted request modalities for one model.
 *
 * An unknown model falls back to text-only: DSH turns a false "no images" into
 * a visible placeholder the user can correct by switching models, while a false
 * "images accepted" sends bytes to an endpoint that rejects the whole request.
 */
export declare function inputModalitiesFor(modelId: string): Array<'text' | 'image'>;
/**
 * Thinking-token budget one Anthropic-route reasoning level asks for.
 *
 * The registry's two extra levels are covered too: `xhigh` sits between `high`
 * and `max` (it is the level Claude Opus 5 / Fable 5 and Muse Spark 1.3 expose
 * above `high`), and `minimal` is the cheapest supported budget.
 */
export declare function anthropicThinkingBudget(effort: string): number | null;
/**
 * Output cap the official registry DECLARES for one model, or undefined when it
 * declares none.
 *
 * A registry that declares no cap is not a model with a small cap: it is a model
 * whose cap the provider decides. The table this plugin shipped before carried
 * a hand-written cross-provider guess for those models, and a guess is wrong in
 * both directions - too small truncates the answer, too large is refused by the
 * provider. The official registry is the only authority, so a model that
 * declares nothing there declares nothing on the wire either.
 */
export declare function declaredMaxOutputTokens(modelId: string): number | undefined;
/**
 * Output cap the host reserves against when the caller asks for none.
 *
 * This is HOST metadata: the number the settings card shows and the number a
 * compaction reserves against. It is NOT a wire cap, and a request that carries
 * no cap of its own sends none - see `requestMaxTokens` in `./mapper.ts`.
 */
export declare function maxOutputTokensFor(modelId: string): number;
/**
 * Context windows used before the live catalog has ever been fetched.
 *
 * The public `/provider/v1/models` endpoint reports `context_length` for every
 * model and is the authority once reachable; these values only keep the model
 * picker usable on a machine that cannot reach the catalog yet. They are drawn
 * from the registry rather than hand-listed, so a model cannot drift between the
 * offline fallback and its real capability entry.
 */
export declare const FALLBACK_MODELS: ReadonlyArray<{
    id: string;
    name: string;
    contextWindow: number;
}>;
//# sourceMappingURL=types.d.ts.map