/**
 * Static facts and catalog shaping for the Antigravity (ACP) line.
 *
 * Everything here answers one question: what may this line claim about a model
 * without guessing? ACP publishes model ids and thinking levels at *runtime*,
 * per session, from the account that is signed in. So the only durable facts in
 * this file are the provider identity, the level vocabulary, and the rules for
 * collapsing the server's tier-suffixed ids back into one selectable model.
 *
 * The previous Antigravity line hard-coded a model table because Cloud Code
 * Assist published none to a third-party client. ACP does publish one, and a
 * hard-coded table beside it would be a second source of truth for the same
 * upstream fact - exactly the failure mode this line exists to avoid.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/types
 */
import type { LlmModelInfo, LlmResolvedModelInfo } from '@deepseek-ai/dsh-llm';
import type { AntigravityAcpModelDto } from '../../shared/antigravity-acp-contracts.ts';
/** Provider route this line registers. */
export declare const PROVIDER_ID = "antigravity-acp";
/** Neutral English display name; the localized name comes from the host i18n table. */
export declare const PROVIDER_NAME = "Antigravity (ACP)";
/** File name of the persisted catalog snapshot, under `<DSH_HOME>/storages/`. */
export declare const CATALOG_SNAPSHOT_NAME = "antigravity-acp";
/** Directory the automatic download lands in, under `<DSH_HOME>/cache/`. */
export declare const BINARY_CACHE_DIR = "antigravity-acp";
/** Environment override for the executable, checked before automatic download. */
export declare const BINARY_ENV_VAR = "DSH_ANTIGRAVITY_ACP_BIN";
/**
 * Thinking-level vocabulary, least to greatest.
 *
 * ACP does not name a level set in the protocol: the server publishes one in the
 * `thought_level` config option and encodes a model's own ladder in its
 * `availableModels` suffixes. This order only decides presentation order and
 * the "is this level string one we understand" test; it never invents a level a
 * model does not publish.
 */
export declare const EFFORT_ORDER: readonly ["low", "medium", "high", "xhigh", "max"];
/** One thinking level this line understands. */
export type AntigravityAcpEffort = (typeof EFFORT_ORDER)[number];
/** Whether one string is a thinking level this line understands. */
export declare function isEffort(value: string): value is AntigravityAcpEffort;
/**
 * Which sign-in method to hand the agent when it asks for one.
 *
 * The server publishes whatever method list the installed CLI supports, and the
 * order below is the line's preference: the personal OAuth flow first, then the
 * terminal flow, then a business account, then the API-key forms. This lives
 * here - not beside one call site - because two call sites ask the same question:
 * a main-model session (`adapter.openSession`) and the catalogue read
 * (`catalog.readCatalogFrom`). They used to disagree, one of them hard-coding
 * `oauth-personal` and getting a method the server never offered.
 *
 * @param authMethods - The ids the server announced in `initialize`.
 * @returns The method id to request.
 */
export declare function preferAuthMethod(authMethods: readonly string[]): string;
/** One model as the ACP server announced it, before collapsing. */
export interface AcpAvailableModel {
    modelId: string;
    name?: string;
}
/** The `model` config option as the ACP server announced it. */
export interface AcpModelOption {
    value: string;
    name?: string;
}
/**
 * Collapse the server's tier-suffixed model ids into one selectable model each.
 *
 * The server publishes two different lists that describe the same catalog:
 *
 * - `configOptions[model].options` - the values `session/set_config_option`
 *   accepts. These are the base ids (`gemini-4-carbon`).
 * - `availableModels` - the tier ids the model picker itself shows
 *   (`gemini-4-carbon-low`).
 *
 * A model's own ladder is the set of tier suffixes published for it. A model
 * with no suffixes (its id already carries the tier, such as
 * `gpt-oss-120b-medium`) publishes no ladder, and this function says so with an
 * empty list rather than borrowing a global one: `reasoning` is then simply not
 * offered for it.
 *
 * The `thought_level` option is deliberately NOT consulted here. That option
 * describes the levels of whichever model the session currently has selected -
 * Argon publishes low/medium/high - so intersecting every model's ladder with
 * it silently dropped the fourth level a newer model publishes for itself
 * (`gemini-4-hydrogen-xhigh` never reached the picker).
 *
 * @param options - The `model` option values, in server order.
 * @param availableModels - The tier ids, in server order.
 * @returns One entry per selectable model, with its ladder least to greatest.
 */
export declare function collapseModels(options: readonly AcpModelOption[], availableModels: readonly AcpAvailableModel[]): AntigravityAcpModelDto[];
/**
 * Project one collapsed model into harness model metadata.
 *
 * `context` is omitted when the server published no window: an absent context is
 * "not declared", while a fabricated one would let the harness compact a prompt
 * the model could have taken.
 *
 * @param provider - Registered provider route.
 * @param model - One collapsed model.
 * @returns Harness-facing model info.
 */
export declare function toModelInfo(provider: string, model: AntigravityAcpModelDto): LlmModelInfo;
/**
 * Project one collapsed model into exact-route metadata, including its ladder.
 *
 * @param provider - Registered provider route.
 * @param model - One collapsed model.
 * @returns Harness-facing resolved model info, with `reasoning` only when a ladder was published.
 */
export declare function toResolvedModelInfo(provider: string, model: AntigravityAcpModelDto): LlmResolvedModelInfo;
/**
 * Pick the model entry a caller's model id names.
 *
 * An id the catalog does not list is still resolvable - the harness accepts
 * unlisted ids on purpose - so this returns a minimal entry for it instead of
 * failing the call. What it does NOT do is guess a ladder for that id.
 *
 * @param models - Collapsed catalog.
 * @param modelId - Id the caller asked for.
 * @returns The catalog entry, or a bare one for an unlisted id.
 */
export declare function findModel(models: readonly AntigravityAcpModelDto[], modelId: string): AntigravityAcpModelDto;
/** JSON-RPC error code the official server answers with when no credentials are cached. */
export declare const ACP_AUTH_REQUIRED_CODE = -32000;
/** Sentence shown when the official server has no cached credentials. */
export declare const AUTH_REQUIRED_MESSAGE = "Antigravity is not signed in. Run `agy acp --login` in a terminal, or start the sign-in from this card.";
/** Sentence shown when no usable `agy` executable could be found or downloaded. */
export declare function missingBinaryMessage(detail: string): string;
//# sourceMappingURL=types.d.ts.map