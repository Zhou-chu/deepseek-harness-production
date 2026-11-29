import { LlmError } from "@deepseek-ai/dsh-llm";
//#region src/host/common/llm-compat.ts
/**
* Version bridge for the harness conversation model.
*
* Harness 0.1.7 flattened tool results: `tool-result` stopped being a content
* block inside a user-role message and became a first-class `role: 'tool'`
* message carrying `toolCallId`/`isError` directly, while
* `GenerateOptions.messages` widened from `Message[]` to `RequestMessage[]` and
* `MessageSourceMap` lost its catch-all `plugin` kind.
*
* Every mapper in this package reads the pre-0.1.7 vocabulary, so the request
* path normalizes once at the adapter boundary ({@link normalizeGenerateOptions})
* and the mappers keep one vocabulary on every supported harness generation.
* The types below are that vocabulary: real harness block types for everything
* the two generations share, plus this package's own `tool-result` block.
*
* @module dsh-chatgpt-subscription/llm-compat
*/
/**
* `@deepseek-ai/dsh-llm@0.2.2-rc.3` 将 `new LlmError(msg, code, options)` 的第 2 参数收窄为
* `BuiltinLlmFailureCode`，但运行时构造函数与 `LlmFailure.code` 仍接受任意非空字符串，
* 且插件各线路长期使用 `PROVIDER_ERROR` / `UPSTREAM` 等自定义码。这里保持同一运行时引用，
* 仅在编译期将 `code` 放宽为 `string` 以同时兼容全世代 harness。
*/
const LlmError$1 = LlmError;
/** This package's kind in the harness message-source map. */
const PLUGIN_MESSAGE_SOURCE_KIND = "dsh-chatgpt-subscription";
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** Read a message body's blocks, keeping every entry that carries a block tag. */
function readBlocks(raw) {
	if (!Array.isArray(raw)) return [];
	return raw.filter((block) => isRecord(block) && typeof block.type === "string");
}
/**
* The first value that is a non-empty string.
*
* Used for fields the two generations spell in different places: a value that
* is present but empty must not shadow a real one further down the chain, which
* is what `??` alone does.
*/
function firstNonEmptyString(...values) {
	for (const value of values) if (typeof value === "string" && value !== "") return value;
	return "";
}
/**
* The result block a `role: 'tool'` message already carries inside its body.
*
* Some harness generations deliver the call id inside the result block rather
* than on the message, and one shape carries both: `role: 'tool'` with a
* `tool-result` block holding the id. Reading only the message-level fields
* leaves {@link toolCallIdOf} nothing to find.
*/
function embeddedToolResult(content) {
	if (content.length !== 1) return void 0;
	const [block] = content;
	return block?.type === "tool-result" ? block : void 0;
}
/**
* The call id one `role: 'tool'` message associates with its `tool-call`.
*
* The id is the only thing tying a result to the call it answers: a mapper that
* sends it empty makes every result an orphan and tells the repair pass that no
* call was answered, which some gateways reject outright (WorkBuddy answers
* `11148`, "tool calls and tool results do not match"). It therefore has to be
* read from every place the harness generations put it — the message, the
* message's source, and the result block inside the body — and an empty string
* must not shadow a later, real one.
*/
function toolCallIdOf(raw, source, embedded) {
	return firstNonEmptyString(raw.toolCallId, raw.callId, source?.callId, embedded?.toolCallId);
}
/**
* Normalize one harness message list into {@link Message}.
*
* A 0.1.7 `role: 'tool'` message is re-wrapped as the user-role message holding
* one {@link ToolResultBlock} that the mappers expect, keeping the tool
* provenance (`kind: 'tool'`) they use to tell a real tool result from a user
* turn. A message that already carries that block keeps its own body instead of
* nesting a second `tool-result` around it. Everything a newer harness adds
* beside that keeps its own shape.
* @param messages - Messages straight off the request options, in either generation's shape.
* @returns The same conversation in the pre-0.1.7 vocabulary.
*/
function normalizeMessages(messages) {
	const normalized = [];
	for (const raw of messages ?? []) {
		if (!isRecord(raw)) continue;
		const content = readBlocks(raw.content);
		if (raw.role === "tool") {
			const source = isRecord(raw.source) ? raw.source : void 0;
			const embedded = embeddedToolResult(content);
			const callId = toolCallIdOf(raw, source, embedded);
			const isError = raw.isError === true || embedded?.isError === true;
			normalized.push({
				id: raw.id,
				role: "user",
				content: [{
					type: "tool-result",
					toolCallId: callId,
					content: embedded === void 0 ? content : embedded.content,
					...isError ? { isError: true } : {}
				}],
				source: {
					kind: "tool",
					callId
				}
			});
			continue;
		}
		normalized.push({
			id: raw.id,
			role: typeof raw.role === "string" ? raw.role : "user",
			content,
			...isRecord(raw.source) ? { source: raw.source } : {}
		});
	}
	return normalized;
}
/**
* Normalize request options for the mappers.
* @param options - Request options the harness handed the adapter.
* @returns The same options with {@link Message} history.
*/
function normalizeGenerateOptions(options) {
	return {
		...options,
		messages: normalizeMessages(options.messages)
	};
}
//#endregion
export { PLUGIN_MESSAGE_SOURCE_KIND as n, normalizeGenerateOptions as r, LlmError$1 as t };
