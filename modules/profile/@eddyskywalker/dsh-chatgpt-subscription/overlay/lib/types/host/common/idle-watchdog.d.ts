/**
 * How long one stream may go without a single byte before it is called stalled.
 *
 * Strictly INSIDE the transport's own deadline on purpose. undici answers a
 * stalled HTTP/2 stream at exactly 300 s, so the 300 s every line used to carry
 * never decided anything: the watchdog and the transport expired together, the
 * transport error won the race, and the turn paid the full five minutes of
 * silence before DSH could retry — reported as a severed connection rather than
 * as a stalled one. Two minutes is measured rather than guessed: over the 104
 * requests of the session that prompted this value, the longest wait from a step
 * starting to its first chunk was 65 s (a 210k-token prompt), and the longest
 * silence once chunks were flowing was 6.4 s across 6,539 measured gaps. The
 * adapters also pulse the watchdog when the response headers arrive, so a slow
 * prefill is budgeted apart from in-stream silence instead of being read as a
 * dead stream.
 *
 * `ollama/types.ts` deliberately keeps a longer budget: local inference is
 * compute-bound, and a large prompt can legitimately take minutes to answer.
 */
export declare const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 120000;
export declare const STREAM_IDLE_TIMEOUT_CODE = "LLM_STREAM_IDLE_TIMEOUT";
/**
 * The same budget under the name every provider adapter passes it by.
 *
 * Six provider `types.ts` files each declare their own
 * `STREAM_IDLE_TIMEOUT_MS`, so one line ended up importing a sibling line's copy
 * just to name the same number. This alias is the single home: an adapter that
 * took the constant from another line can take it from here without renaming its
 * local usage, and a line whose budget is its own (ollama) says so in its own
 * `types.ts`.
 */
export declare const STREAM_IDLE_TIMEOUT_MS = 120000;
/**
 * 传输层活动上报器。
 *
 * 计时以「收到传输层数据」为判据，而不是「解析器是否 yield 了可展示片段」：
 * 业务过滤、展示缓冲、摘要截断都只影响展示，不改变连接是否活着。
 */
export interface StreamActivity {
    /** 上报一次不产生消费端可见 chunk 的传输活动，用于重新计时。 */
    pulse(): void;
}
/** 看门狗包裹的流工厂：第二个参数可选，旧的单参调用点仍然合法。 */
export type WatchdogSource<T> = (signal: AbortSignal, activity: StreamActivity) => AsyncIterable<T>;
/**
 * 为异步流包裹可复位的空闲超时看门狗。
 *
 * 当流式 chunk 产出之间的间隔超过 `timeoutMs` 时，主动终止并抛出带有 TIMEOUT 的
 * LlmError。
 *
 * 可选的 `firstValueTimeoutMs` 给「第一个值之前」换一个窗口：响应头回到、首个
 * chunk 尚未产出的那段静默，是模型在预填充或思考，长度随模型与上下文变化，与
 * 「流已经开始却卡住」不是同一件事。首个 chunk 一出去就切回 `timeoutMs`，所以
 * 放宽首帧窗口不会让真正卡住的流多等。省略该参数（或传入与 `timeoutMs` 相等的
 * 值）时只有一段窗口，行为与此前完全一致。
 */
export declare function wrapStreamWithWatchdog<T>(source: WatchdogSource<T>, upstreamSignal: AbortSignal | undefined, timeoutMs?: number, timeoutCode?: string, providerTag?: string, firstValueTimeoutMs?: number): AsyncIterable<T>;
//# sourceMappingURL=idle-watchdog.d.ts.map