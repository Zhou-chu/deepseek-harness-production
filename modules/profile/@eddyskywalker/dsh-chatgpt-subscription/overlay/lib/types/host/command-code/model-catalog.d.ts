/**
 * Command Code model capability table.
 *
 * Transcribed from the official CLI's own model registry - the table it builds
 * `createModelRegistry` over - which is the only authoritative source for which
 * models accept image input and which reasoning levels each one exposes: the
 * public `/provider/v1/models` listing carries an id, a display name, and a
 * context length, but says nothing about modalities or reasoning.
 *
 * Transcribing means the whole table, not the entries someone happened to use.
 * An id the table omits is not treated as merely unknown by the adapter: it
 * falls back to text-only with NO reasoning ladder, so a real model missing
 * from here silently loses its image input and its effort selector. That is how
 * `deepseek/deepseek-v4.1-flash-fast` shipped with no thinking control while
 * the live catalog had been serving it, and how `gpt-6-sol`, `gpt-6-luna`,
 * `gpt-6.1-sol`, `claude-sonnet-5-5`, `claude-opus-5-5`, `xai/grok-4.7`,
 * `z-ai/glm-5.3-flashx` and others went missing at once.
 *
 * Family heuristics are not a substitute. Within one vendor the split is not
 * derivable from the id: `deepseek/deepseek-v4-flash` is text-only while
 * `deepseek/deepseek-v4.1-flash` and `deepseek/deepseek-v4-flash-vision-exp` take
 * images, and `z-ai/glm-5.3-flash` takes images while `zai-org/GLM-5.3` does not.
 *
 * THE TABLE BELOW is the registry `command-code@1.88.4` embeds in its CLI
 * bundle (`dist/cli.mjs`), transcribed in full: 109 entries, in registry order.
 * The redacted snapshot of that registry is checked in under
 * `test/fixtures/command-code/official-model-catalog.json`, and
 * `test/command-code-model-catalog.test.ts` compares this table against it
 * entry by entry, so a later refresh that forgets a model fails the suite
 * instead of shipping silently.
 *
 * Two registry facts are NOT carried through verbatim:
 *
 * - the `off` level, which Command Code spells "do not think" and DSH spells
 *   `none`. The translation happens in `reasoningEffortsFor` (see `./types.ts`),
 *   so the table stays a faithful transcription and keeps `off` where the
 *   registry puts it. Sending the literal `off` would be wrong in the other
 *   direction too: the OpenAI-family wire has no such level, so it is dropped
 *   rather than transmitted (see the request builders in `./mapper.ts`).
 * - the `file` modality, which one model (`meta/muse-wonder-1.0`) declares and
 *   which DSH's own modality vocabulary does not carry. The table keeps it, and
 *   `inputModalitiesFor` narrows it away at the harness boundary.
 *
 * `maxTokens` is the cap the registry DECLARES, and most entries declare
 * none. A null there means the provider decides the cap, not that the model
 * has a small one, so a request must not invent a number for it (see
 * `declaredMaxOutputTokens` in `./types.ts`).
 */
/**
 * One modality the official registry declares for a model.
 *
 * `file` is part of the official vocabulary but not of DSH's: the harness's
 * modality map knows `text` and `image`, and this route sends no file parts, so
 * the registry's `file` never reaches the harness.
 */
export type CommandCodeModality = 'text' | 'image' | 'file';
export interface CommandCodeModelDef {
    id: string;
    name: string;
    /** Accepted request modalities, exactly as the registry declares them. */
    inputModalities: CommandCodeModality[];
    /** Selectable reasoning levels; empty when the model exposes none. */
    reasoningEfforts: string[];
    /** Context window the registry declares, when it declares one. */
    contextWindow: number | null;
    /** Output cap the registry declares, when it declares one; null means it declares none. */
    maxTokens: number | null;
    /** Whether the official catalog hides the model from its own picker. */
    hidden: boolean;
}
/** Every model the Command Code registry describes, in registry order. */
export declare const COMMAND_CODE_MODELS: readonly CommandCodeModelDef[];
/** Registry entry for one model id, or undefined when it describes no such model. */
export declare function commandCodeModelDef(modelId: string): CommandCodeModelDef | undefined;
/**
 * One catalog refresh's changes to the shipped default selection, newest first.
 *
 * Applying these in order reconstructs every earlier unedited selection: remove
 * the ids that refresh added, then restore the ids it retired. Keeping each
 * generation separate matters once two refreshes have shipped; folding their
 * additions into one list would skip the intermediate default entirely.
 */
export interface ShippedDefaultMigration {
    version: string;
    added: readonly string[];
    retired: readonly string[];
}
/** Default-selection deltas recognized by `resolveEnabledModelIds` in `./routes.ts`. */
export declare const SHIPPED_DEFAULT_MIGRATIONS: readonly ShippedDefaultMigration[];
//# sourceMappingURL=model-catalog.d.ts.map