/**
 * The local MCP bridge: the one place where the ACP agent's tool calls become
 * this harness's tool calls.
 *
 * WHY A BRIDGE AT ALL
 *
 * ACP gives an agent its own tools. That is fine for an editor, and wrong for a
 * subscription line inside DSH: a `write_file` performed by the agent process
 * would bypass this harness's permission presets, its sandbox policy, its tool
 * wrappers and its durable tool-result records. So the session is created with a
 * loopback MCP server descriptor whose catalogue is *this request's* tool
 * schemas; the agent asks the bridge to call one, the bridge parks that request
 * and surfaces it to the adapter as an ordinary DSH tool call, and the harness
 * executes it. When the next generation arrives with the result, the parked MCP
 * request is answered with the real bytes (or `isError` for a denial).
 *
 * TRUST BOUNDARY
 *
 * The bridge is reachable by anything on this machine that learns its port and
 * token, so both are minted per session: a fresh 256-bit bearer token, bound to
 * 127.0.0.1 only, `Host` validated, browser `Origin` refused, `POST /mcp` only,
 * and a 1 MiB body cap. A caller that fails any of those is answered 403/413 and
 * never reaches a tool.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/mcp-bridge
 */
import type { ToolSchema } from '@deepseek-ai/dsh-llm';
/** One tool call the agent asked the bridge to perform, parked until DSH answers. */
export interface ParkedToolCall {
    /** Bridge-internal id, also the MCP request id that must be answered. */
    callId: string;
    /** The DSH tool name (unmapped). */
    name: string;
    /** Raw JSON argument text exactly as the agent produced it. */
    argumentsText: string;
}
/** One inline image an MCP tool result hands back to the agent. */
export interface ToolCallImage {
    /** Media type of the bytes, as the store verified it. */
    mediaType: string;
    /** Base64 payload, without a `data:` prefix. */
    data: string;
}
/** What DSH produced for one parked call. */
export interface ToolCallOutcome {
    /** Text handed back to the agent. */
    text: string;
    /**
     * Images the tool produced, handed back as MCP `image` content.
     *
     * A `read_image` result is pixels, not prose. Collapsing it to its text part
     * left the agent with an empty result and no way to tell "the tool ran and the
     * picture is attached" from "the tool returned nothing" - which read to users
     * as the model being unable to see images at all.
     */
    images?: readonly ToolCallImage[];
    /** True when the harness refused or the tool failed; the agent must see an error, not a blank success. */
    isError: boolean;
}
/** MCP descriptor the ACP session receives. */
export interface BridgeDescriptor {
    name: string;
    type: 'http';
    url: string;
    headers: {
        name: string;
        value: string;
    }[];
}
/** Largest body the bridge accepts; a tool result is bounded by the harness, an argument object is small. */
export declare const BRIDGE_MAX_BODY_BYTES = 1048576;
/** Largest tool catalogue the bridge exposes. */
export declare const BRIDGE_MAX_TOOLS = 256;
/** Largest single tool definition the bridge accepts. */
export declare const BRIDGE_MAX_TOOL_BYTES = 131072;
/** Largest number of calls that may be parked at once. */
export declare const BRIDGE_MAX_PENDING = 64;
/** MCP server name advertised to the agent; the reference implementation's own clients key on it. */
export declare const BRIDGE_SERVER_NAME = "dsh-bridge";
/**
 * One bridge, valid for exactly one ACP session and one tool catalogue.
 *
 * A bridge is not reusable across sessions: the catalogue is captured here, and
 * reusing it would let a stale schema reach the agent after the harness's tool
 * set changed.
 */
export declare class McpBridge {
    private server;
    private descriptor;
    private readonly token;
    private readonly exposed;
    private readonly parked;
    private readonly waiters;
    private closed;
    /**
     * @param tools - The exact tool schemas this DSH request carries.
     */
    constructor(tools: readonly ToolSchema[]);
    /** Bind the loopback listener and return the descriptor an ACP session accepts. */
    start(): Promise<BridgeDescriptor>;
    /** Calls parked since the last read, in arrival order. */
    takeParked(): ParkedToolCall[];
    /**
     * How many calls the harness has not picked up yet.
     *
     * Deliberately the *parked* set - calls the agent has made that the harness has
     * not taken yet - and not the responses still held open. The cap exists to stop
     * a runaway agent from piling up calls nobody has picked up; a call the harness
     * already took is one it answers by the next generation, and counting those as
     * well would fire the cap during a legitimate multi-step round.
     */
    get pendingCount(): number;
    /**
     * Resolve one parked call with what the harness produced.
     *
     * @param callId - The id {@link takeParked} handed out.
     * @param outcome - Result text and whether it is an error.
     * @returns whether a parked call answered this id.
     */
    settle(callId: string, outcome: ToolCallOutcome): boolean;
    /**
     * Wait until at least one call is parked or the bridge closes.
     *
     * @param signal - Caller cancellation.
     * @returns true when work is available, false when the wait ended without any.
     */
    waitForWork(signal?: AbortSignal): Promise<boolean>;
    /** Close the listener and refuse every outstanding call. */
    close(): Promise<void>;
    /** Responses parked on their MCP request, keyed by call id. */
    private readonly pendingResponses;
    private handle;
    /** Answer the methods the agent asks before it can call anything. */
    private answer;
    private handleToolCall;
    private authorized;
}
//# sourceMappingURL=mcp-bridge.d.ts.map