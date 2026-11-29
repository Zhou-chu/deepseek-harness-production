/**
 * Hardcoded catalog of the models the MiniMax Code subscription serves.
 *
 * This catalog is hardcoded on purpose. The endpoint documents a
 * `GET /v1/models` route, but it is not configured for subscription traffic and
 * answers 503 `{"errorCode":50115,"errorReason":"direct_route_not_configured"}`
 * (and 401 when queried with `x-api-key`). Nothing in this package may probe it,
 * at startup or otherwise.
 *
 * The first three entries and every number in them are transcribed verbatim
 * from the model table in `~/.minimax/config.yaml` (brief section 2.3). The
 * fourth (M3.1 Flash) no longer is: MiniMax published the GA model on its own
 * Model Invocation page and dropped the `-Preview` suffix there, so it is
 * transcribed from that page's Supported Models table and measured on this
 * subscription endpoint on 2026-10-19. No value here is inferred from another
 * provider's catalog.
 */
import type { MinimaxCodeModelOption, MinimaxCodeReasoningEffort } from '../../shared/minimax-code-contracts.ts';
/**
 * How one model's thinking behaves.
 *
 * - `always-on`    — thinking cannot be turned off and has no selectable level;
 * - `toggle`       — thinking is on by default and can be disabled;
 * - `forced-effort` — thinking is forced on and a level can be selected.
 */
export type MinimaxCodeThinkingMode = 'always-on' | 'toggle' | 'forced-effort';
/** One model the MiniMax Code subscription serves. */
export interface MinimaxCodeCatalogModel {
    /** Exact model id to put on the wire. */
    id: string;
    /** Display name shown in the picker. */
    name: string;
    /** Context window the account is entitled to by default. */
    contextWindow: number;
    /** Larger window the model can reach, when one is offered as an option. */
    optionalContextWindow: number | null;
    /** Output cap the model accepts. */
    maxTokens: number;
    /**
     * Input the model accepts.
     *
     * Declared as the wire accepts it, which is also what this line can put on that
     * wire — a capability listed here is a claim DSH's capability pipeline acts on
     * (prompt admission, the model picker, subagent delegation), so listing
     * something the mapper cannot encode would be a promise the route breaks.
     *
     * Video is now listed for the models that take it. It was not, because the
     * route had no video byte reader; the reader arrived with the shared video
     * request layer (see `../common/video-request.ts` and the Kimi Code line's
     * `video-store.ts`), and a live probe confirmed this endpoint decodes a
     * `{ type: 'video', source: { type: 'base64', ... } }` block.
     *
     * The inline path still tops out well below the documented 50 MB per clip,
     * because base64 grows bytes by 4/3 against a 64 MB request body; the budget is
     * `MAX_REQUEST_VIDEO_BYTES` in ./types.ts. Media above that inline ceiling is
     * not refused — it is uploaded: this line implements the Files API
     * (./files-api.ts), and the adapter posts the bytes to
     * `{messagesBase}/files/upload` and rewrites the block as an
     * `mm_file://<file_id>` reference before the request goes out.
     */
    inputModalities: readonly ('text' | 'image' | 'video')[];
    /** How thinking behaves on this model. */
    thinking: MinimaxCodeThinkingMode;
    /**
     * Levels the model accepts, in escalating order.
     *
     * A single `default` entry means the model has no selectable level: the picker
     * shows one always-on option rather than inventing a gradient the model does
     * not document.
     */
    reasoningEfforts: readonly MinimaxCodeReasoningEffort[];
    /**
     * Level used when the conversation does not pick one.
     *
     * Null for a model with no selectable level (an always-on one): there is
     * nothing to put on the wire, and a value here would be a promise the route
     * cannot keep.
     */
    defaultReasoningEffort: MinimaxCodeReasoningEffort | null;
    /**
     * Attachments the model's FILES API accepts, when it states a bound.
     *
     * This is the max_attachments_count that ships with the model's file-API
     * capability block, and it describes the UPLOAD path's attachment ceiling,
     * NOT a limit on the inline images this line sends: a live probe of the
     * subscription endpoint served 4, 5, 8, 9, 10, 12, 20 and 48 inline images on
     * M3 with HTTP 200, so enforcing this number inline would drop images the
     * service accepts. The inline bound is the request-body budget instead.
     *
     * The value is also not settled. The model's current file-API capability
     * block states `max_attachments_count: 4` for BOTH M3 and M3.1-Flash, while
     * the M3 entry below still carries 9, inherited from the earlier snapshot it
     * was transcribed from. One of the two is a stale number and which one needs a
     * probe against the upload path, not another reading of the docs — so the
     * figure is left as is, on purpose, rather than quietly rounded to the
     * documented one. See the M3 entry's own note.
     */
    maxAttachments: number | null;
    /** Largest single image the model accepts, in bytes. */
    maxImageBytes: number | null;
    /** Largest single video the model accepts, in bytes. */
    maxVideoBytes: number | null;
    /**
     * Whether this line actually serves a files API for this model.
     *
     * Not documentation only. ./files-api.ts implements the upload (the adapter
     * posts to `{messagesBase}/files/upload` and sends an `mm_file://<file_id>`
     * reference back), a 12-hour assumed TTL on every stored id, isolation of
     * those ids per uploading account, and a cache that reuses an id for bytes
     * already uploaded. The adapter calls it wherever media outgrows the inline
     * ceiling.
     *
     * The one capability it lacks is deletion, and the service gives it no way to
     * have one: there is no list or delete route on this surface (`GET /files`
     * answers 503 `direct_route_not_configured`), so an expired id is inferred
     * locally from the TTL and can never be confirmed or reclaimed server-side.
     */
    filesApiDocumented: boolean;
    /** One-line description, from the model table. */
    description: string;
}
/**
 * The four ids the subscription serves today.
 *
 * `MiniMax-M3` is the durable default: it is the flagship the measured request
 * used, and it is the one model whose wire behaviour is directly attested.
 *
 * The fourth id used to be `MiniMax-M3.1-Flash-Preview`. MiniMax published
 * `MiniMax-M3.1-Flash` (no suffix) and the preview id was measured answering
 * 200 on the same day, so the catalog carries the GA name only. Anything still
 * naming the preview id in a stored selection, a `provider/model` route string
 * or a doc must be rewritten, or it resolves to a model this build has no entry
 * for.
 */
export declare const MINIMAX_CODE_MODELS: readonly MinimaxCodeCatalogModel[];
/**
 * The id a model name resolves to now.
 *
 * The WIRE still carries whatever id the caller asked for, so a session
 * recorded under the old id keeps talking to the id it was recorded with - and
 * keeps its replayed thinking blocks, whose signatures belong to that model.
 * Only the LOOKUP is renamed: a retired id now finds the same catalog entry
 * the new id finds, so its capabilities, its context window and its thinking
 * shape stay exactly what they were.
 */
export declare function resolveMinimaxCodeModelId(modelId: string): string;
/** Registry entry for one model id, or undefined when the id is unknown. */
export declare function minimaxCodeModelDef(modelId: string): MinimaxCodeCatalogModel | undefined;
/**
 * Membership test for one known model id.
 *
 * A retired id counts: it still names a model this line serves, so a caller
 * asking whether an id is known gets the honest answer instead of a denial
 * that would only be true of the spelling.
 */
export declare function isMinimaxCodeModelId(value: unknown): boolean;
/** Display name for one model id, falling back to the raw id so nothing is hidden. */
export declare function minimaxCodeModelName(modelId: string): string;
/** Every model id the picker offers, in catalog order. */
export declare function minimaxCodeModelIds(): string[];
/**
 * Whether one effort id means "thinking off".
 *
 * The subscription table spells the disabled state "none-thinking" while the
 * shared contract's effort vocabulary has no such member, so a caller that
 * nevertheless asks for an off state (an older preference file, a hand-built
 * request) is recognized here rather than silently treated as "on".
 */
export declare function isThinkingDisabledEffort(value: unknown): boolean;
/**
 * The effort level to put on the wire for one model.
 *
 * NULL means "this request carries no `output_config.effort`", which is what
 * the official agent sends when the conversation picked no level. Every model in
 * this catalog states null as its default, so a request that names no effort
 * states no effort.
 *
 * An unknown value falls back to the model's documented default, so a caller
 * cannot talk this route into a level the model does not list - and with that
 * default being null, an unknown level now means no level rather than the most
 * expensive one.
 */
export declare function effortForModel(modelId: string, requested: string | undefined | null): MinimaxCodeReasoningEffort | null;
/**
 * Smallest context window an override may name.
 *
 * Exported because the settings route validates POSTed overrides against the
 * same number this reader uses: if they drifted, the route would accept a value
 * the reader then treats as absent, and the card would show a saved override
 * that silently does nothing.
 */
export declare const MIN_CONTEXT_WINDOW = 1000;
/**
 * The effective context window for one model.
 *
 * One reader for both the status card and the request path, because the two
 * disagreeing is the exact failure this override can cause: the card would show
 * a window the request builder then ignored, and the user would see a request
 * clamped to the catalog's number with nothing on screen explaining why.
 *
 * A non-positive or sub-minimum override is treated as absent rather than
 * clamped: the route never stores one (it validates them), so seeing one means
 * the document was hand-edited, and inventing a window from it would size every
 * request on that model against a number the user never chose.
 */
export declare function contextWindowForModel(modelId: string, contextWindowOverrides: Record<string, number> | undefined): number;
/**
 * The catalog ids the user's stored selection actually resolves to.
 *
 * A stored list that still equals the shipped default has never been edited, so
 * it cannot know about models a later release added; treating it as "everything
 * the catalog currently offers" is what keeps a first run from hiding a new
 * model behind an unedited default. Any explicit edit is honoured exactly, and
 * an id the catalog no longer serves is dropped so the picker cannot offer a
 * model this build has no entry for.
 */
export declare function resolveMinimaxCodeEnabledModelIds(stored: readonly string[], enabled?: boolean): string[];
/**
 * The settings-card rows for the whole shipped catalog.
 *
 * Every model is present, enabled or not: the card toggles rows, so a disabled
 * model has to be rendered to be re-enabled. `contextWindow` is the effective
 * window and `defaultContextWindow` the catalog's own number, which is what lets
 * the card show a modified row as modified.
 */
export declare function buildMinimaxCodeModelOptions(storedEnabledModelIds: readonly string[], contextWindowOverrides: Record<string, number>, enabled?: boolean): MinimaxCodeModelOption[];
//# sourceMappingURL=model-catalog.d.ts.map