/**
 * Static catalog of the models the Kimi Code subscription serves.
 *
 * Transcribed from the official model table at
 * https://www.kimi.com/code/docs/en/kimi-code/models.html. Model version names
 * (K3, K2.8 Preview) are NOT valid request ids: only the ids below may appear in
 * a request body, or the service answers 401 "Your model id does not exist".
 */
import type { KimiCodeReasoningEffort, KimiCodeThinkingType } from '../../shared/kimi-code-contracts.ts';
/**
 * Request-body ceiling the 1M-context tier defaults to.
 *
 * The 2 MB figure this line used to apply to every model comes from the gateway's
 * generic error example and was never measured against a 1M window, while a real
 * 1M session (3-4 MB of Chinese prose) hits it long before the window is full.
 * The official kimi-cli ships no byte guard at all, so the ceiling is this
 * plugin's own safety net rather than a client requirement.
 *
 * 8 MiB is sized so bytes never become the binding limit for a 1M session: that
 * window's body is roughly 4 MB of English or 4.5 MB of dense Chinese, so 8 MiB
 * leaves nearly double the headroom. What binds first is the model's own token
 * window — the service answers "Your request exceeded model token limit", which
 * common/context-overflow.ts already normalizes to CONTEXT_WINDOW_EXCEEDED, so
 * compaction and retry behave exactly as they did before.
 *
 * The number is still an UPPER BOUND pending measurement, not a documented
 * gateway limit: a deployment that has measured its own gateway pins the real
 * figure with DSH_KIMI_CODE_MAX_BODY_BYTES. The 256K tier keeps 2 MB, where the
 * old ceiling and the window line up.
 */
export declare const LONG_CONTEXT_MESSAGE_BODY_BYTES: number;
/** One model the Kimi Code endpoint serves to subscription accounts. */
export interface KimiCodeCatalogModel {
    /** Exact model id to put on the wire. */
    id: string;
    /** Display name shown in the picker. */
    name: string;
    /** Marketing version the id maps to, e.g. K3. */
    version: string;
    /**
     * Context window used unless the user overrides it.
     *
     * For `k3` this is deliberately the Moderato-tier 256K bound rather than the
     * 1M the model can reach: the server rejects a request that exceeds the
     * signed-in plan's entitlement with a 401, so a session that silently grew
     * past 256K on a Moderato account would fail hard instead of compacting.
     * Allegretto-and-above users raise it with the context-window override.
     */
    contextWindow: number;
    /** Context the highest tier unlocks, when it is larger than {@link contextWindow}. */
    maxContextWindow: number | null;
    /** Floor for the dynamic wire budget, NOT a ceiling or DSH defaultMaxTokens. */
    maxTokens: number;
    /**
     * Local default for the gateway request-body ceiling, graded by context tier.
     *
     * This is the per-model default {@link maxRequestBodyBytesFor} returns when no
     * environment override is set. It is NOT a documented gateway limit: the 1M
     * tier's 8 MiB is a still-unmeasured upper bound (see
     * {@link LONG_CONTEXT_MESSAGE_BODY_BYTES}), and the 256K tier keeps the 2 MiB
     * figure this line applied to every model before the split.
     */
    maxRequestBodyBytes: number;
    /** Input the model accepts; DSH only maps the text and image entries. */
    inputModalities: readonly ('text' | 'image' | 'video')[];
    /** Thinking levels the model accepts, in escalating order. */
    reasoningEfforts: readonly KimiCodeReasoningEffort[];
    /** Thinking level used when the conversation does not pick one. */
    defaultReasoningEffort: KimiCodeReasoningEffort | null;
    /**
     * How the model handles thinking, when the official table states it.
     *
     * `only` means the model reasons at every level and the service rejects a
     * disabled-thinking request with HTTP 400, so its effort list must never be
     * offered with `none` in it. Absent for every model whose table entry does
     * not say, which is not the same as "can be switched off".
     */
    thinkingType?: KimiCodeThinkingType;
    /** Subscription tier needed for the full model, when not every member has it. */
    minimumPlan: string | null;
    /** Subscription tier needed for the full context window, when it differs. */
    contextPlan: string | null;
    /** One-line description from the official table. */
    description: string;
    /**
     * Whether the model accepts message-level tool declarations.
     *
     * Taken from the capability list the official client ships in its own managed
     * model table, which is more specific than the wire documentation (that names
     * K3 alone, because it describes the K3 request schema):
     *
     * - k3, k3-256k, kimi-for-coding -> declared;
     * - kimi-for-coding-highspeed   -> NOT declared.
     *
     * The live `/v1/models` listing remains authoritative when it speaks: its own
     * `supports_dynamic_tools` overrides this flag, including to turn it off.
     */
    supportsDynamicTools: boolean;
    /**
     * Relative quota cost of this model against the cheapest one.
     *
     * `null` where the official table publishes no multiplier for the id. The
     * number is never guessed: this field is the only place a user can see why
     * one model spends quota faster than another, so an invented 1x would
     * understate a model that is really 2x or 3x.
     */
    quotaMultiplier: number | null;
    /** How fast the model emits output. */
    speed: 'regular' | 'highspeed';
}
/**
 * The ids the subscription serves today.
 *
 * `kimi-for-coding` is the alias that never changes: Moonshot upgrades the model
 * behind it in place (K2.7 Code became K2.8 Preview without a config change), so
 * this entry is the durable default a user can leave selected.
 */
export declare const KIMI_CODE_MODELS: readonly KimiCodeCatalogModel[];
/** Registry entry for one model id, or undefined when the id is unknown. */
export declare function kimiCodeModelDef(modelId: string): KimiCodeCatalogModel | undefined;
/** Membership test for one known model id. */
export declare function isKimiCodeModelId(value: unknown): boolean;
/** Display name for one model id, falling back to the raw id so nothing is hidden. */
export declare function kimiCodeModelName(modelId: string): string;
//# sourceMappingURL=model-catalog.d.ts.map