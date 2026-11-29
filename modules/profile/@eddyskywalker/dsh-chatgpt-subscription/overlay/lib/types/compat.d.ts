/**
 * Compatibility constants for the ChatGPT-backed Codex flow. The backend and
 * OAuth parameters are not a public third-party API contract, so every such
 * value is isolated here for review and rollback.
 */
export declare const CHATGPT_OAUTH_ISSUER: "https://auth.openai.com";
export declare const CHATGPT_OAUTH_CLIENT_ID: "app_EMoamEEZ73f0CkXaXp7hrann";
export declare const OAUTH_CALLBACK_HOST: "localhost";
export declare const OAUTH_CALLBACK_PORT: 1455;
export declare const OAUTH_CALLBACK_PATH: "/auth/callback";
export declare const OAUTH_REDIRECT_URI: "http://localhost:1455/auth/callback";
export declare const OAUTH_SCOPE: "openid profile email offline_access";
/**
 * The `originator` every request to the Codex backend presents.
 *
 * The backend keys behaviour off this value and treats it as one client
 * identity, so it is a single constant for the whole request path - the
 * responses endpoint, the model listing, the image and search endpoints all
 * present the same one.
 *
 * The official CLI sends `codex_cli_rs`, and that is what this line sends now:
 * the backend routes and gates on it, so presenting anything else makes this
 * line a different client than the one the service is shaped for.
 */
export declare const CODEX_ORIGINATOR: "codex_cli_rs";
/**
 * The `originator` the OAuth sign-in presents.
 *
 * Deliberately NOT the request originator. The sign-in exchange is a different
 * surface with its own registration, and `opencode` is the value this line has
 * always presented there; changing the sign-in identity is a separate risk from
 * aligning the request identity, so the two are kept apart on purpose.
 */
export declare const OAUTH_ORIGINATOR: "opencode";
export declare const OAUTH_LOGIN_TIMEOUT_MS: number;
/**
 * The device-code grant: the one sign-in path a headless host can finish.
 *
 * The browser flow redirects to a *fixed* `http://localhost:1455/auth/callback`
 * registered against this OAuth client, so it cannot be completed from a server:
 * nothing listens on that loopback port there, and an HTTPS page cannot reach it
 * anyway (mixed content). The device grant takes the redirect out of the
 * picture — the user types a short code on a page on their own machine and this
 * process polls for the result.
 *
 * Same client id as the browser flow, because it is the same registration. These
 * are that registration's device endpoints, verified against the live service.
 */
export declare const OAUTH_DEVICE_USERCODE_URL: "https://auth.openai.com/api/accounts/deviceauth/usercode";
export declare const OAUTH_DEVICE_TOKEN_URL: "https://auth.openai.com/api/accounts/deviceauth/token";
export declare const OAUTH_DEVICE_VERIFY_URL: "https://auth.openai.com/codex/device";
/**
 * The redirect the device grant redeems its authorization code against.
 *
 * Nothing listens on it: the device endpoint hands the code to this process
 * directly and the token endpoint only checks it against the grant.
 */
export declare const OAUTH_DEVICE_REDIRECT_URI: "https://auth.openai.com/deviceauth/callback";
/** Deadline used when a grant states no usable `expires_at` (the live one is ~15 min out). */
export declare const OAUTH_DEVICE_GRANT_LIFETIME_MS: number;
/** Poll interval used when a grant states no usable `interval` (the live one answers `"5"`). */
export declare const OAUTH_DEVICE_POLL_INTERVAL_SECONDS = 5;
/**
 * Floor for a fractional poll interval (a grant answering `"0.2"`), so it cannot
 * turn the loop into a spin. `"0"`, a negative or an unparseable value never get
 * this far: `parseGrantInterval` already replaced them with the 5 s default.
 */
export declare const OAUTH_DEVICE_MIN_POLL_INTERVAL_MS = 1000;
export declare const TOKEN_REFRESH_MARGIN_MS = 60000;
export declare const ROUTE_PREFIX: "/api/dsh-chatgpt-subscription";
/**
 * Version this line presents to the Codex backend in its `user-agent`.
 *
 * It must equal `package.json`'s version: a stale value here reports a plugin
 * version that no release ever shipped, and nothing else in the build notices.
 * `test/responses-client.test.ts` asserts the two agree, so a release that
 * forgets this constant fails the suite instead of shipping quietly.
 */
export declare const PLUGIN_VERSION: "0.80.4";
export declare const CODEX_CHATGPT_PROVIDER_ID: "codex-chatgpt";
export { MINIMAX_CODE_PROVIDER_ID, MINIMAX_CODE_ROUTE_PREFIX } from './shared/minimax-code-contracts.ts';
export declare const CODEX_API_BASE: "https://chatgpt.com/backend-api/codex";
export declare const CODEX_RESPONSES_URL: "https://chatgpt.com/backend-api/codex/responses";
export declare const CODEX_IMAGE_GENERATION_URL: "https://chatgpt.com/backend-api/codex/images/generations";
/**
 * The edit route: the same image surface, addressed for reference-image input.
 *
 * A generation has nothing to modify and goes to `/images/generations`; a
 * request that names reference images is an EDIT and goes here, with those
 * images carried inline in a JSON `images` array. It is a separate route, not a
 * flag on the generation body, so the two are stated as two constants.
 */
export declare const CODEX_IMAGE_EDIT_URL: "https://chatgpt.com/backend-api/codex/images/edits";
export declare const CODEX_SEARCH_URL: "https://chatgpt.com/backend-api/codex/alpha/search";
export declare const CODEX_USAGE_URL: "https://chatgpt.com/backend-api/wham/usage";
/**
 * The live model listing the subscription serves.
 *
 * Unlike the public `/v1/models`, this endpoint answers the *subscription*
 * entitlement: which models this plan can call, their real context window, and
 * the reasoning levels each one accepts. `client_version` is required and is the
 * same value the official CLI sends.
 */
/**
 * Upstream Codex CLI release this line mirrors.
 *
 * The official client stamps its own version on the wire - in the
 * `user-agent` and in the model listing's `client_version` query - and the
 * backend reads both to decide which client surface it is talking to. This
 * value is the release whose request protocol, Responses Lite shape and model
 * catalog this line implements, so it is stated once and used by both.
 *
 * It is deliberately NOT the plugin version: the plugin release cycle and the
 * upstream release cycle are independent, and the backend compares this
 * number against upstream clients, not against npm.
 */
export declare const CODEX_UPSTREAM_VERSION: "0.166.0";
export declare const CODEX_CLIENT_VERSION: "0.166.0";
export declare const CODEX_MODELS_URL: "https://chatgpt.com/backend-api/codex/models?client_version=0.166.0";
/**
 * Beta gate the Codex backend expects on every responses request.
 *
 * The subscription backend is served under a beta flag, not as stable API:
 * without this header the endpoint is a different (and, on older builds,
 * rejected) surface. Kept as a single constant so the value is reviewable in
 * one place with the rest of the wire contract in `wire-auth.ts`.
 */
export declare const CODEX_OPENAI_BETA: "responses=experimental";
export declare const CODEX_RESET_CREDITS_URL: "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits";
export declare const CODEX_RESET_CREDITS_CONSUME_URL: "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume";
export declare const CODEX_IMAGE_TOOL_NAME: "codex_image_generate";
export declare const CODEX_IMAGE_MODEL: "gpt-image-2";
export declare const CODEX_SEARCH_PROVIDER_ID: "codex-subscription";
export declare const CODEX_FETCH_PROVIDER_ID: "codex-subscription";
export declare const QUOTA_CACHE_MS = 60000;
export declare const QUOTA_MIN_UPSTREAM_INTERVAL_MS = 15000;
export declare const OAUTH_AUTHORIZE_URL: "https://auth.openai.com/oauth/authorize";
export declare const OAUTH_TOKEN_URL: "https://auth.openai.com/oauth/token";
//# sourceMappingURL=compat.d.ts.map