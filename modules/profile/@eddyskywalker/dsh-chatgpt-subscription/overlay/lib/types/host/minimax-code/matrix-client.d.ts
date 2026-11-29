/**
 * The Matrix media gateway client for the MiniMax Code subscription.
 *
 * The Messages route (`{agentBase}/mavis/api/v1/llm/v1/messages`) carries the
 * chat surface only. Everything else the subscription can do — video generation,
 * video understanding, image and audio tools — lives behind a SECOND prefix on
 * the SAME origin: `{agentBase}/mavis/api/v1/mcp/<tool>`. Nothing in
 * ./client.ts reaches it, and this module is that missing half.
 *
 * Why the endpoint set is what it is (docs/minimax-video-design-spec.md section
 * 3, and the live probe in scripts/probe-minimax-matrix-gateway.probe.ts):
 *
 * - the host is the AGENT host, not the API host. cn is `https://agent.minimax.cn`
 *   and global is `https://agent.minimax.io`, both already named by
 *   ./types.ts's REGION_HOSTS. `agent.minimaxi.com` is the CHECK-IN surface's
 *   host — the upstream tree spells it LEGACY (matrix-env.ts:28) — and pointing
 *   a media call at it would miss.
 * - authentication is the subscription bearer and nothing else. The measured
 *   request carried exactly accept / authorization / content-type / user-agent
 *   and was answered HTTP 200 `base_resp.status_code: 0`. The `yy` /
 *   `x-timestamp` / `x-signature` triple belongs to the check-in surface, and
 *   `user_id` / `biz_id` / `request_sk` are gated on a non-prod build env and
 *   resolve to {} in prod, so none of them is sent here either.
 *
 * TWO FAILURE KINDS, and they are not the same verdict:
 *
 * - a BUSINESS failure is HTTP 200 with `base_resp.status_code !== 0` OR with a
 *   non-zero TOP-LEVEL `code`. Both are the service accepting the request,
 *   understanding it, and refusing it: retrying the same body asks the same
 *   question again and gets the same answer, so it is terminal. Upstream proves
 *   the same pair (packages/agent-tools/src/cloud/matrix-tools/client.ts:140-158)
 *   and a client that only reads the first one reports a refusal as a success.
 * - a REQUEST failure is a non-2xx status. Which one it is (a refused
 *   credential, back-pressure, an overloaded gateway, a malformed body) is
 *   decided by {@link classifyMinimaxFailure}, which this line already uses for
 *   every other refusal it reports.
 *
 * The classification SHAPE is reused rather than reinvented: `code`,
 * `message`, `retryable`, `accountScoped`. A caller that reads a verdict from
 * the Messages route and a caller that reads one from here must not have to
 * know which surface produced it.
 *
 * @module dsh-chatgpt-subscription/minimax-code/matrix-client
 */
import { HarnessError } from '@deepseek-ai/dsh-llm';
import type { MinimaxCodeRegion } from '../../shared/minimax-code-contracts.ts';
import { type MinimaxFailureClassification } from './adapter.ts';
/** Prefix every Matrix media tool hangs off. */
export declare const MATRIX_API_PREFIX = "/mavis/api/v1/mcp";
/**
 * User agent the gateway was measured to accept.
 *
 * NOT the package's own product token (./types.ts USER_AGENT). A media call is
 * a first-party-client surface rather than an LLM endpoint, and the measured
 * shape sent this literal; the note in ./types.ts about not impersonating the
 * official app is about the TELEMETRY headers (`yy` and friends), which are
 * still never sent.
 */
export declare const MATRIX_USER_AGENT = "MiniMaxAgent";
/** Default per-call time budget, matching the upstream media-tool timeout table. */
export declare const MATRIX_DEFAULT_TIMEOUT_MS = 120000;
/** Path segment of the video-understanding tool. */
export declare const MATRIX_TOOL_VIDEOS_UNDERSTAND = "videos_understand";
/** Path segment of the async video-generation submit tool. */
export declare const MATRIX_TOOL_SUBMIT_VIDEO = "submit_video_generation";
/** Path segment of the async video-generation query tool. */
export declare const MATRIX_TOOL_QUERY_VIDEO = "query_video_generation";
/** Path segment of the presigned-upload broker. */
export declare const MATRIX_TOOL_GET_UPLOAD_URL = "get_upload_url";
type FetchLike = typeof fetch;
/**
 * The Matrix media route for one region and tool.
 *
 * @param region - subscription region (`cn` or `global`).
 * @param tool - tool path segment, e.g. `videos_understand`.
 * @returns the absolute endpoint URL.
 */
export declare function matrixToolUrl(region: MinimaxCodeRegion, tool: string): string;
/**
 * The complete header set of one Matrix request: exactly four entries.
 *
 * Kept as a function of the token alone so a test can assert the absence of the
 * check-in surface's signature headers and the routing headers by name, rather
 * than trusting that nobody added one later.
 *
 * @param accessToken - subscription access token.
 * @returns the four headers, in the measured spelling.
 */
export declare function matrixRequestHeaders(accessToken: string): Record<string, string>;
/**
 * One settled Matrix call.
 *
 * `body` is the parsed JSON envelope with `base_resp` still on it, so a caller
 * can read `status_msg` when it needs the service's own wording. Payload fields
 * sit at the TOP level of that envelope on every tool this line has read.
 *
 * The one top-level key that is NOT a payload field is `code`: it is the
 * envelope's second status code, already proven zero by the time a response is
 * returned (see {@link businessStatusOf}).
 */
export interface MatrixToolResponse {
    /** The tool the call named. */
    readonly tool: string;
    /** HTTP status of the answer. */
    readonly status: number;
    /** Parsed JSON object body. */
    readonly body: Record<string, unknown>;
}
/** One Matrix failure, carrying the verdict the rest of the line speaks. */
export declare class MatrixToolError extends HarnessError {
    /** The reused classification: `code`/`message`/`retryable`/`accountScoped`. */
    readonly classification: MinimaxFailureClassification;
    /** HTTP status when there was one; undefined for a transport failure. */
    readonly status: number | undefined;
    /** The tool the failing call named. */
    readonly tool: string;
    constructor(message: string, code: string, classification: MinimaxFailureClassification, tool: string, status?: number);
}
/** Error code for a business refusal (HTTP 200, `base_resp.status_code !== 0`). */
export declare const MATRIX_BUSINESS_ERROR_CODE = "MINIMAX_MATRIX_BUSINESS_ERROR";
/** Error code for a non-2xx answer. */
export declare const MATRIX_HTTP_ERROR_CODE = "MINIMAX_MATRIX_HTTP_ERROR";
/** Error code for a request that never produced a response. */
export declare const MATRIX_TRANSPORT_ERROR_CODE = "MINIMAX_MATRIX_TRANSPORT_ERROR";
/** Error code for a call that outlived its budget. */
export declare const MATRIX_TIMEOUT_ERROR_CODE = "MINIMAX_MATRIX_TIMEOUT";
/** Options for {@link callMatrixTool}. */
export interface CallMatrixToolOptions {
    /** Subscription region; decides which agent host is used. */
    readonly region: MinimaxCodeRegion;
    /** Subscription access token (bearer). */
    readonly accessToken: string;
    /** Tool path segment, e.g. `videos_understand`. */
    readonly tool: string;
    /** JSON request body. */
    readonly body: Record<string, unknown>;
    /** Injected fetch, so tests never touch the network. */
    readonly fetchFn?: FetchLike;
    /** Caller cancellation. */
    readonly signal?: AbortSignal;
    /** Per-call budget; defaults to {@link MATRIX_DEFAULT_TIMEOUT_MS}. */
    readonly timeoutMs?: number;
}
/**
 * Call one Matrix media tool and return its parsed envelope.
 *
 * @param options - region, credential, tool, body and the injectable transport.
 * @returns the parsed envelope, with the business status already proven zero.
 * @throws MatrixToolError for a business refusal, a non-2xx answer, a transport
 *   failure, or a timeout. Every one carries a reused classification.
 */
export declare function callMatrixTool(options: CallMatrixToolOptions): Promise<MatrixToolResponse>;
/**
 * Read one payload field out of an envelope, trying the shapes this gateway
 * has been observed to use.
 *
 * Top level first — that is where every measured tool puts its payload — then
 * `data` and `result` for a tool that nests it. Undefined when none of them
 * carries the key, so the caller refuses rather than reading a missing field as
 * an empty string.
 *
 * @param body - the parsed envelope.
 * @param key - the field name the tool documents.
 * @returns the value, whatever it is, or undefined.
 */
export declare function matrixPayloadField(body: Record<string, unknown>, key: string): unknown;
export {};
//# sourceMappingURL=matrix-client.d.ts.map