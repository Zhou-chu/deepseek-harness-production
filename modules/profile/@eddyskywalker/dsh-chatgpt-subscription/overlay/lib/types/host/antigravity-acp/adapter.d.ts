/**
 * The Antigravity (ACP) LLM adapter: one DSH model call, translated into one ACP
 * turn on the official `agy` process.
 *
 * The shape of a turn
 * -------------------
 * A DSH generation that needs no tool is a single `stream()` call: prompt the
 * agent, forward its text, finish. A generation that needs a tool spans *two*
 * `stream()` calls, and the second one must not start a new agent turn - the
 * agent is still sitting inside the first, waiting on the MCP request it made.
 * This class therefore keeps a *live turn* per DSH session: the ACP session, the
 * bridge, and how much history that turn has already been told about.
 *
 * A turn that ends without a tool round does not lose its ACP session: it is
 * parked *dormant* together with the process it runs on, and the next user
 * message on the same DSH session is sent as an increment on that same
 * conversation. That is worth more than the prefill it saves. A session created
 * per message hands a thinking model a hundred-message transcript and hopes it
 * picks out the newest line; the observed failure was a model re-running the
 * conversation's *first* request when the user wrote "go with option A".
 *
 * Reuse is never assumed. The prefix the agent was told about must still match
 * the harness's history (the history module's fingerprint), the tool catalogue
 * the bridge exposed must be unchanged, and a different model or effort is
 * applied with `session/set_config_option` on the same conversation. A
 * compaction, an edited turn, a new tool set, a dead process, or a refused
 * reconfiguration all fall back to a fresh session fed the complete history - and
 * that replay ends with a history boundary marker, so it is read as a transcript
 * rather than as a task list.
 *
 * Where the tool calls come from
 * ------------------------------
 * The bridge (see `mcp-bridge.ts`) parks the agent's MCP `tools/call` and this
 * adapter surfaces it as an ordinary DSH tool call. The harness executes it with
 * its own permissions and records the result; the next generation hands that
 * result back here, which answers the parked request. The agent then continues
 * inside the *same* ACP prompt.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/adapter
 */
import { LlmAdapter, type GenerateOptions as HarnessGenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import { type AttachmentImageReader } from '../common/request-images.ts';
import type { AntigravityAcpModelDto, AntigravityAcpUsageDto } from '../../shared/antigravity-acp-contracts.ts';
import { AcpClient, type AcpClientHandlers } from './acp-client.ts';
import type { AntigravityAcpSettingsStore } from './settings.ts';
import { PROVIDER_ID } from './types.ts';
/**
 * First-output budget.
 *
 * The agent may think for minutes before its first byte: the live probe on a
 * thinking model showed the prompt accepted and then silence, and this repository
 * already carries the same lesson on its Kimi line. 240 s is the value the
 * previous Antigravity line measured as safe for a thinking model.
 */
export declare const ACP_FIRST_OUTPUT_TIMEOUT_MS = 240000;
/** Idle budget between protocol messages once the agent has started answering. */
export declare const ACP_STREAM_IDLE_TIMEOUT_MS = 120000;
/** How many finished processes stay warm for the next turn. */
export declare const DEFAULT_IDLE_PROCESS_LIMIT = 2;
/** How long a warm process may sit unused. */
export declare const DEFAULT_IDLE_PROCESS_TIMEOUT_MS = 300000;
/** How many turns may be in flight at once before this line refuses rather than queueing forever. */
export declare const DEFAULT_MAX_ACTIVE_TURNS = 4;
/**
 * How many ACP sessions one agent process may open before it is recycled.
 *
 * Every turn that cannot be continued on an existing conversation creates a fresh
 * ACP session, so a warm process that is reused indefinitely accumulates sessions
 * and whatever the agent keeps beside each of them - including conversations whose
 * process outlived their parked session. The reference implementation caps this at
 * 100 and recycles; the same number is used here so the two behave alike under a
 * long session.
 */
export declare const DEFAULT_MAX_SESSIONS_PER_PROCESS = 100;
/**
 * How many finished ACP sessions stay parked, ready for the next user message.
 *
 * A parked session pins the agent process it runs on, and that process is not
 * small (244 MB in the reference report). Two is the number of conversations a
 * person is realistically switching between; beyond that the parked session is
 * recycled and its process goes back to the idle pool, which keeps the spawn
 * cheap even when the conversation is not.
 */
export declare const DEFAULT_DORMANT_SESSION_LIMIT = 2;
/** How long one parked session stays ready before its process is recycled. */
export declare const DEFAULT_DORMANT_SESSION_TIMEOUT_MS = 300000;
/** Where the executable comes from. */
export interface AcpLaunch {
    /** Absolute path of the executable. */
    command: string;
    /** Arguments that select ACP stdio mode (`acp` plus any flags). */
    args: string[];
    /** Version string when the resolver could read one. */
    version?: string;
}
/** The catalog view this adapter advertises. */
export interface AcpCatalogView {
    models: AntigravityAcpModelDto[];
    /** True when this is a rehydrated snapshot rather than a live read. */
    synced: boolean;
}
/** Options this adapter is constructed with. */
export interface AntigravityAcpAdapterOptions {
    /** This line's own preferences. */
    settings: AntigravityAcpSettingsStore;
    /** Resolve the executable; rejects with a user-readable message when none is usable. */
    resolveLaunch(): Promise<AcpLaunch>;
    /** Read the live catalogue, or undefined while the line cannot reach the agent. */
    loadCatalog(options?: {
        signal?: AbortSignal;
    }): Promise<AcpCatalogView | undefined>;
    /** Durable image reader for prompt images. */
    attachments?: AttachmentImageReader;
    /** Working directory each ACP session is created in. */
    cwd?(): string;
    /** Test seam: construct the protocol client for one process. */
    spawnClient?(launch: AcpLaunch, cwd: string, handlers: AcpClientHandlers): AcpClient;
    /** Idle warm processes to keep for the next turn. */
    idleProcessLimit?: number;
    /** How long one warm process may sit idle. */
    idleProcessTimeoutMs?: number;
    /** Turns allowed in flight at once. */
    maxActiveTurns?: number;
    /** ACP sessions one warm process may open before it is recycled. */
    maxSessionsPerProcess?: number;
    /** Finished ACP sessions kept ready for the next user message. */
    dormantSessionLimit?: number;
    /** How long one parked session may sit unused. */
    dormantSessionTimeoutMs?: number;
    /** Clock seam. */
    now?(): number;
}
/** The adapter itself. */
export declare class AntigravityAcpAdapter extends LlmAdapter {
    private readonly options;
    private readonly live;
    /** Finished sessions, keyed by DSH session, waiting for the next user message. */
    private readonly dormant;
    private readonly idle;
    private activeTurns;
    private lastUsage;
    /**
     * Context occupancy reported by `usage_update`, when the server sends it.
     *
     * Kept apart from {@link lastUsage} on purpose: occupancy is how full the
     * context window is, not how many tokens a turn billed, and collapsing the two
     * is how a card ends up showing a fabricated cost.
     */
    private lastOccupancy;
    constructor(options: AntigravityAcpAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    /** Token counts of the last completed turn, for the status card. */
    usage(): AntigravityAcpUsageDto | undefined;
    /** Context occupancy of the live turn, when the server reported it. */
    occupancy(): {
        used: number;
        size: number;
        at: number;
    } | undefined;
    listModels(provider: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: HarnessGenerateOptions): AsyncIterable<StreamChunk>;
    /** Close every process this adapter owns. */
    dispose(): Promise<void>;
    /**
     * Resolve which turn this generation belongs to, then hand back its stream.
     *
     * Setup is `await`ed before the first chunk on purpose: a failure to resolve
     * the executable or create the ACP session must surface as a rejected stream,
     * not as an empty answer.
     */
    private runAsIterable;
    private run;
    /** Start a fresh ACP session for one generation and stream its answer. */
    private startTurn;
    /** Continue the live turn after the harness executed its tools. */
    private continueTurn;
    /** Drain one turn's updates, yielding harness chunks as they arrive. */
    private pump;
    /**
     * Answer one `session/request_permission`.
     *
     * Two different requests arrive here and they do not deserve the same answer.
     * A request for a call the agent makes on the bridge is the agent asking to run
     * a DSH tool; the bridge already hands that call to the harness, which applies
     * its own permission presets, so refusing it here would deny the very route
     * this line exists to provide. A request for the agent's own tool is answered
     * by `permissionPolicy`, because nothing downstream of it is governed by DSH.
     *
     * @param params - The request payload, including the tool call it is about.
     * @returns The option id to select, or undefined to answer `cancelled`.
     */
    private answerPermission;
    private spawn;
    private cwd;
    private openSession;
    private applyConfig;
    /**
     * Select the model, then the thinking level, falling back to the model variant
     * the server publishes for a level the current model does not list.
     *
     * `thought_level` is scoped to the model the session already has selected, so
     * it is applied after the model. The previous order set the level first and
     * replaced the model after it, which kept the level of the model the session
     * started on. Some models publish a level as a model variant instead of a
     * thinking level (`gemini-4-hydrogen-xhigh`): selecting that variant is what
     * makes the server accept the fourth level.
     *
     * @param client - The connection running this turn.
     * @param sessionId - The ACP session the turn belongs to.
     * @param model - The model the caller asked for.
     * @param effort - The requested thinking level, when the caller or settings named one.
     */
    private applyModelAndEffort;
    private applyConfigQuietly;
    private sendPrompt;
    /**
     * Abandon one live turn.
     *
     * The turn cannot be resumed by the harness any more, so its prompt is cancelled
     * and its process is handed back to the pool. Disposing the process instead -
     * what this used to do - made every cancellation pay a fresh spawn and the
     * agent's own start-up wait on the next message.
     */
    private closeTurn;
    /**
     * Account for one turn exactly once, then hand its process back.
     *
     * Every ending goes through here: a completed stream parks the conversation, an
     * abandoned one releases the process, and a turn whose live entry was replaced
     * releases it too - it no longer owns this session's conversation, so parking it
     * would replace the parked one with a transcript nobody is talking to.
     *
     * The `closed` flag is what makes this safe to call from a second path: the pump
     * finishing after a cancellation, and a cancellation arriving after the pump
     * finished, both used to be able to decrement `activeTurns` or release a process
     * twice.
     *
     * @param turn - The turn being ended.
     * @param parkAllowed - Whether a conversation may be left parked behind it.
     */
    private finishTurn;
    /**
     * Ask the agent to stop the prompt this turn left running.
     *
     * `session/cancel` is an ACP notification, not a request, so it is written
     * without waiting for an answer: a prompt that already settled ignores it, and a
     * client that waited would hang on a server that never replies.
     */
    private cancelTurn;
    /**
     * Whether the parked session is still a prefix of the history about to be sent.
     *
     * Three questions, and every one of them must answer yes: the process is alive,
     * the bridge still exposes the tool catalogue the agent listed (the bridge
     * publishes no change feed, so a different set cannot reach a resumed session),
     * and the harness history still begins with exactly what the agent was told.
     *
     * @param entry - The parked session.
     * @param options - The generation about to run.
     */
    private usableDormant;
    /**
     * Continue a parked session with only what the harness added since.
     *
     * @param entry - The parked session to reuse.
     * @param options - The generation about to run.
     * @param settings - This line's own preferences, read for the native-tool policy.
     * @param effort - The thinking level this generation asked for.
     * @param images - Images resolved for this request.
     * @param signal - Caller cancellation.
     * @param activity - Watchdog pulse.
     * @returns the stream, or undefined when the session could not be reused. On
     * that path the process has already been handed back, so the caller starts a
     * cold turn rather than failing the generation.
     */
    private resumeDormant;
    /**
     * Keep a finished turn's session ready for the next user message.
     *
     * The bridge stays open on purpose: its endpoint is what the parked session's
     * tool list points at, and closing it would leave the agent calling a port
     * nobody answers.
     */
    private park;
    /**
     * Drop a parked session and hand its process back to the pool.
     *
     * The conversation itself is abandoned rather than closed with `session/close`:
     * not every agent version this line supports answers that request, and a request
     * that never settles would occupy one of the client's protocol slots for the
     * life of the process. The next turn opens a fresh conversation on the same warm
     * process.
     */
    private closeDormant;
    /**
     * Take one warm process out of the pool.
     *
     * A process that has opened its session budget is disposed here rather than
     * handed back: the cap exists so a long-lived process does not accumulate
     * agent-side session state forever.
     *
     * @returns the client and the sessions it already opened, or undefined.
     */
    private checkoutIdle;
    /** Re-install per-turn handlers on a reused client. */
    private attachHandlers;
    /** Hand one turn's process back to the idle pool, disposing it when it is spent. */
    private release;
    private visibleModels;
    private now;
}
/**
 * The instruction prepended to every prompt while a bridge is attached.
 *
 * ACP gives the agent its own tools, and a native `write_file` would modify the
 * workspace without passing through this harness at all - no permission prompt,
 * no sandbox policy, no durable tool-result record. The bridge cannot unload
 * them, so the only defence that costs nothing is to say so: the agent is told
 * that its own filesystem and terminal tools are unavailable for this turn and
 * that every action must go through the provided tool.
 *
 * This is a protocol-level guardrail, not an OS sandbox: an agent that ignores
 * it can still act. The adapter detects that case separately (see
 * `assertNoNativeTool`) and cancels the turn rather than letting it continue.
 */
export declare const BRIDGE_ONLY_INSTRUCTION: string;
export { PROVIDER_ID };
//# sourceMappingURL=adapter.d.ts.map