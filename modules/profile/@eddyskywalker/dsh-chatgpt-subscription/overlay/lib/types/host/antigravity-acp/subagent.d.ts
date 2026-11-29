/**
 * The Antigravity (ACP) subagent backend.
 *
 * A subagent here is a *whole agent*, not a model call: it gets the ACP server's
 * own tools, its own session and its own working directory. That is the honest
 * shape of the protocol - ACP has no tool-less or raw-model mode - and it is why
 * this backend advertises no start-time capabilities it cannot honour.
 *
 * The asymmetry against the main-model line is deliberate and documented in
 * `docs/antigravity-acp-line-plan.md`: as a subagent there is no DSH agent loop
 * in the child to execute a bridge's tool calls, so the child runs the official
 * agent's tools. As a main model the same agent's tool calls are routed back to
 * DSH through the MCP bridge, where the harness's permissions apply.
 *
 * ## Why the seam below is declared locally
 *
 * This package supports harness generations from 0.1.2-alpha.5 onward, and the
 * `@deepseek-ai/dsh-subagent` package does not exist on all of them. Importing
 * it - even as a type - would make the bundle unresolvable on those generations,
 * and adding it to `peerDependencies` would make `npm install` fail there. The
 * four method shapes this backend implements are therefore declared here and
 * probed at runtime, the same way the settings and credential seams are.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/subagent
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ContentBlock } from '../common/llm-compat.ts';
import { AcpClient, type AcpClientHandlers } from './acp-client.ts';
import type { AcpLaunch } from './adapter.ts';
import type { AntigravityAcpSettingsStore } from './settings.ts';
/** Provider name this line registers under. */
export declare const SUBAGENT_PROVIDER_NAME = "antigravity-acp";
/** Budget for one subagent run's single prompt. */
export declare const SUBAGENT_PROMPT_TIMEOUT_MS: number;
/**
 * How many delegated runs may be in flight at once.
 *
 * The same number the main-model half allows (`DEFAULT_MAX_ACTIVE_TURNS` in
 * `adapter.ts`), applied to this backend's own runs. Delegation used to be
 * unbounded: every run spawns a whole official agent (244 MB in the reference
 * report), and nothing stopped a burst of subagents from doing it all at once
 * while the line's own switch was still on. Kept as a separate budget rather than
 * shared with the main-model turns so a burst of delegation cannot lock the user
 * out of their own conversation.
 */
export declare const DEFAULT_MAX_ACTIVE_RUNS = 4;
/** Why one subagent run ended, in the seam's vocabulary. */
export type AntigravitySubagentStopReason = 'completed' | 'max-tokens' | 'refusal' | 'aborted' | 'error';
/** One run's terminal result, in the seam's vocabulary. */
export interface AntigravitySubagentResult {
    output: readonly ContentBlock[];
    diagnostic?: string;
    stopReason: AntigravitySubagentStopReason;
}
/** One run handle, in the seam's vocabulary. */
export interface AntigravitySubagentRun {
    id: unknown;
    result: Promise<AntigravitySubagentResult>;
    dispose(): Promise<void>;
}
/**
 * The agent options this backend can honour.
 *
 * ACP can select a model and a thinking level on a session and nothing else: it
 * has no temperature, no stop sequence and no output-token cap. `maxTokens` is
 * therefore read and dropped rather than refused - refusing it would make every
 * caller that passes a cap fail for a bound the protocol cannot express.
 */
export interface AntigravitySubagentAgentOptions {
    /** Model id to select on the child's ACP session. */
    readonly model?: string;
    /** Thinking level to apply, when the server publishes one for that model. */
    readonly reasoningEffort?: string;
    /** Dropped: ACP has no output-token cap. */
    readonly maxTokens?: number;
}
/** The part of `SubagentStartRequest` this backend reads. */
export interface AntigravitySubagentStartRequest {
    readonly cwd: string;
    readonly prompt: readonly ContentBlock[];
    /** Host-requested model and effort, when the caller selected them. */
    readonly agentOptions?: AntigravitySubagentAgentOptions;
    readonly signal?: AbortSignal;
}
/** The part of `SubagentProvider` this backend implements. */
export interface AntigravitySubagentProvider {
    readonly name: string;
    readonly capabilities: {
        readonly agentOptions: boolean;
        readonly agentPreset: boolean;
        readonly outputSchema: boolean;
        readonly depthLimit: boolean;
    };
    readonly inheritsParentContext: boolean;
    start(request: AntigravitySubagentStartRequest): Promise<AntigravitySubagentRun>;
}
/** What the backend needs from the line. */
export interface AntigravityAcpSubagentOptions {
    /** Resolve the executable. */
    resolveLaunch(): Promise<AcpLaunch>;
    /** This line's preferences (permission policy and default effort). */
    settings: AntigravityAcpSettingsStore;
    /** Delegated runs allowed in flight at once. */
    maxActiveRuns?: number;
    /** Test seam. */
    spawnClient?(launch: AcpLaunch, cwd: string, handlers: AcpClientHandlers): AcpClient;
}
/**
 * Register the backend when the host offers a `subagents` service.
 *
 * A host without that service is not a failure: this line's main-model half works
 * on every supported generation, and the subagent half simply does not exist
 * there. The disposer is returned so plugin unload removes the backend.
 *
 * @param ctx - Plugin context.
 * @param options - The line's executable resolver and preferences.
 * @returns Disposer, or undefined when this host has no subagent service.
 */
export declare function registerAntigravityAcpSubagent(ctx: Context, options: AntigravityAcpSubagentOptions): (() => void) | undefined;
/**
 * Build the provider described above.
 *
 * @param options - The line's executable resolver and preferences.
 * @returns A provider with no start-time capabilities: it accepts a task and a
 * working directory, and that is all.
 */
export declare function createProvider(options: AntigravityAcpSubagentOptions): AntigravitySubagentProvider;
//# sourceMappingURL=subagent.d.ts.map