import { n as PLUGIN_MESSAGE_SOURCE_KIND } from "./llm-compat--WsaC9K6.js";
import * as dshLlm from "@deepseek-ai/dsh-llm";
import { HarnessError, createUserMessage } from "@deepseek-ai/dsh-llm";
import { NativeToolExecutor } from "@deepseek-ai/dsh-tool-executor-native";
import { AsyncLocalStorage } from "node:async_hooks";
//#region src/host/codemode/discovery.ts
/**
* 造三个发现工具（外加可选的 `code_debug`）。
*
* @param rules - 已归一化的规则。
* @param catalog - 当前清单的读取函数。
* @param debug - 调试信息读取函数（`code_debug` 用）。
* @returns 原始工具定义数组。
*/
function createDiscoveryDefinitions(rules, catalog, debug) {
	const [listTool, searchTool, describeTool, debugTool] = rules.options.metaTools;
	const definitions = [];
	if (listTool !== void 0) definitions.push(listDefinition(listTool, catalog));
	if (searchTool !== void 0) definitions.push(searchDefinition(searchTool, rules, catalog));
	if (describeTool !== void 0) definitions.push(describeDefinition(describeTool, catalog));
	if (rules.options.debug && debugTool !== void 0) definitions.push(debugDefinition(debugTool, debug));
	return definitions;
}
/** `code_tools_list`：整份清单（含被遮蔽的）。 */
function listDefinition(name, catalog) {
	return {
		name,
		description: "List every tool this session can call from a program, including the ones hidden from the model list.",
		parameters: {
			type: "object",
			additionalProperties: false,
			properties: { namespace: {
				type: "string",
				description: "Only tools of this namespace (MCP server name, or \"plugin\")."
			} }
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				required: ["tools"],
				properties: { tools: {
					type: "array",
					items: {
						type: "object",
						additionalProperties: false,
						required: [
							"name",
							"description",
							"namespace"
						],
						properties: {
							name: { type: "string" },
							description: { type: "string" },
							namespace: { type: "string" }
						}
					}
				} }
			},
			render: (_args, value) => [{
				type: "text",
				text: value.tools.map((hit) => hit.name + "  [" + hit.namespace + "]  " + hit.description).join("\n")
			}]
		},
		async execute(args) {
			const namespace = namespaceOf(args);
			return { tools: catalog().filter((entry) => namespace === void 0 || namespaceOfName(entry.name) === namespace).map((entry) => ({
				name: entry.name,
				description: clip(entry.description),
				namespace: namespaceOfName(entry.name)
			})) };
		}
	};
}
/** `code_tools_search`：按名字 / 描述排序检索，返回完整参数 schema。 */
function searchDefinition(name, rules, catalog) {
	return {
		name,
		description: "Rank callable tools against a free-text query and return their full parameter schemas. The intended first step before calling a hidden tool.",
		parameters: {
			type: "object",
			additionalProperties: false,
			required: ["query"],
			properties: {
				query: {
					type: "string",
					description: "What you need, in words."
				},
				limit: {
					type: "number",
					description: "Maximum rows (default 8)."
				},
				namespace: {
					type: "string",
					description: "Only tools of this namespace."
				}
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				required: ["tools"],
				properties: {
					fallback: {
						type: "boolean",
						description: "True when nothing matched and the rows are a namespace browse instead."
					},
					tools: {
						type: "array",
						items: {
							type: "object",
							additionalProperties: false,
							required: [
								"name",
								"namespace",
								"description",
								"parameters"
							],
							properties: {
								name: { type: "string" },
								namespace: {
									type: "string",
									description: "Namespace of the tool: an MCP server name, or \"plugin\"."
								},
								description: { type: "string" },
								parameters: {},
								output: { description: "The tool's declared output schema, when it has one." }
							}
						}
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: value.tools.length === 0 ? "No tool matched that query, and this session has no tools to browse." : (value.fallback === true ? "No exact match. These are the callable tools, grouped by namespace — call one by exact name, or refine the query:" : "") + value.tools.map((hit) => hit.name + "  [" + hit.namespace + "]\n  " + hit.description + "\n  parameters: " + safeJson(hit.parameters) + (hit.output === void 0 ? "" : "\n  output: " + safeJson(hit.output))).join("\n\n")
			}]
		},
		async execute(args) {
			const record = typeof args === "object" && args !== null ? args : {};
			const query = typeof record["query"] === "string" ? record["query"] : "";
			const rawLimit = record["limit"];
			const limit = typeof rawLimit === "number" && Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 8;
			const namespace = namespaceOf(args);
			const candidates = catalog().filter((entry) => namespace === void 0 || namespaceOfName(entry.name) === namespace);
			const terms = [...new Set(tokenize(query))];
			const { indexed, documentFrequency } = buildIndex(candidates);
			const scored = [];
			for (const item of indexed) {
				const score = scoreOf(item, terms, documentFrequency, indexed.length, query);
				if (terms.length > 0 && score <= 0) continue;
				scored.push({
					indexed: item,
					score
				});
			}
			scored.sort((left, right) => right.score - left.score || left.indexed.entry.name.localeCompare(right.indexed.entry.name));
			const hits = scored.slice(0, limit);
			if (hits.length > 0) return { tools: hits.map((row) => ({
				name: row.indexed.entry.name,
				namespace: namespaceOfName(row.indexed.entry.name),
				description: clip(row.indexed.entry.description),
				parameters: row.indexed.entry.parameters,
				...row.indexed.entry.output === void 0 ? {} : { output: row.indexed.entry.output }
			})) };
			return {
				tools: browseByNamespace(candidates, limit),
				fallback: true
			};
		}
	};
}
/** `code_tools_describe`：一个工具的完整描述与参数 schema。 */
function describeDefinition(name, catalog) {
	return {
		name,
		description: "Describe one callable tool by exact name: its description and complete parameter schema.",
		parameters: {
			type: "object",
			additionalProperties: false,
			required: ["name"],
			properties: { name: {
				type: "string",
				description: "Exact tool name."
			} }
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				required: ["found"],
				properties: {
					found: { type: "boolean" },
					name: { type: "string" },
					namespace: { type: "string" },
					description: { type: "string" },
					parameters: {},
					output: { description: "The tool's declared output schema, when it has one." }
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: value.found !== true ? "No tool named that is callable from this session." : String(value.name) + "  [" + String(value.namespace) + "]\n" + String(value.description) + "\nparameters: " + safeJson(value.parameters) + (value.output === void 0 ? "" : "\noutput: " + safeJson(value.output))
			}]
		},
		async execute(args) {
			const record = typeof args === "object" && args !== null ? args : {};
			const wanted = typeof record["name"] === "string" ? record["name"] : "";
			const entry = catalog().find((row) => row.name === wanted);
			if (entry === void 0) return { found: false };
			return {
				found: true,
				name: entry.name,
				namespace: namespaceOfName(entry.name),
				description: clip(entry.description),
				parameters: entry.parameters,
				...entry.output === void 0 ? {} : { output: entry.output }
			};
		}
	};
}
/** `code_debug`：最近若干次 describe 决策（只在程序内可见）。 */
function debugDefinition(name, debug) {
	return {
		name,
		description: "Read the last few catalog decisions of this preset (visible vs hidden tool names). Diagnostics only.",
		parameters: {
			type: "object",
			additionalProperties: false,
			properties: { limit: {
				type: "number",
				description: "Maximum entries (default 5)."
			} }
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				required: ["entries"],
				properties: { entries: {
					type: "array",
					items: {}
				} }
			},
			render: (_args, value) => [{
				type: "text",
				text: safeJson(value.entries)
			}]
		},
		async execute(args) {
			const record = typeof args === "object" && args !== null ? args : {};
			const limit = typeof record["limit"] === "number" && record["limit"] > 0 ? Math.floor(record["limit"]) : 5;
			const all = debug();
			return { entries: Array.isArray(all) ? all.slice(-limit) : [all] };
		}
	};
}
/** 读一个可选 namespace 参数。 */
function namespaceOf(args) {
	if (typeof args !== "object" || args === null) return void 0;
	const value = args["namespace"];
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
/**
* 零命中时的兜底浏览：按 namespace 分组，每组给出若干名字。
*
* 一次失败的检索不该让模型空手而归——它多半只会换词再搜一次，或者干脆瞎猜名字。
* 这里直接给出分好组的清单，等于把「再搜」换成「挑一个」。
*
* @param entries - 当前清单。
* @param limit - 总行数上限。
* @returns 与命中同形的行。
*/
function browseByNamespace(entries, limit) {
	const groups = /* @__PURE__ */ new Map();
	for (const entry of entries) {
		const namespace = namespaceOfName(entry.name);
		const bucket = groups.get(namespace);
		if (bucket === void 0) groups.set(namespace, [entry]);
		else bucket.push(entry);
	}
	const ordered = [...groups.entries()].sort((left, right) => right[1].length - left[1].length || left[0].localeCompare(right[0]));
	const rows = [];
	for (const [namespace, bucket] of ordered) for (const entry of bucket.slice(0, 2)) {
		if (rows.length >= limit) return rows;
		rows.push({
			name: entry.name,
			namespace,
			description: clip(namespace + ": " + entry.description),
			parameters: entry.parameters,
			...entry.output === void 0 ? {} : { output: entry.output }
		});
	}
	return rows;
}
/** 一个工具名所属的 namespace。 */
function namespaceOfName(name) {
	if (!name.startsWith("mcp__")) return "plugin";
	const rest = name.slice(5);
	const cut = rest.indexOf("__");
	return cut < 0 ? rest : rest.slice(0, cut);
}
/**
* 中日韩文字范围：扩展 A、基本区、兼容表意文字、日文假名、韩文音节。
*
* 用 fromCharCode 拼而不写转义：这个字符类写错一层反斜杠不会报错，只会让中日韩
* 分词整条静默失效（查询被切成空 token，然后按字母序返回一堆无关工具）。
*/
const CJK_RUN = new RegExp("[" + String.fromCharCode(13312) + "-䶿一-鿿豈-﫿぀-ヿ가-힯]+", "g");
/** 英文 / 数字词。 */
const WORD_RUN = /[a-z0-9]+/g;
/**
* 分词：拉丁词按词切，中日韩按单字 + 二元组（作为分词器的廉价替代）。
*
* **刻意不做中英对照**。工具的检索词来自工具自己（名字、描述、参数名），跨语言
* 落差交给模型：说明段明确要求用英文关键词检索，而模型本来就会翻译。一张手写的
* 同义词表只能覆盖写表的人想到的那几个词，覆盖率永远是问号，维护成本却是常态。
*
* @param text - 任意文本（工具名、描述、参数名或查询）。
* @returns 查询词。
*/
function tokenize(text) {
	const value = String(text ?? "").toLowerCase();
	const tokens = [];
	for (const word of value.match(WORD_RUN) ?? []) tokens.push(word);
	for (const run of value.match(CJK_RUN) ?? []) {
		if (run.length === 1) tokens.push(run);
		for (let index = 0; index + 1 < run.length; index += 1) tokens.push(run.slice(index, index + 2));
	}
	return tokens;
}
/**
* 参数名也是强信号：`instId`、`sql`、`channel` 这类词往往只出现在参数里，而它恰恰是
* 用户或模型用来定位工具的那个词。
*
* @param parameters - 工具的参数 JSON Schema。
* @returns 参数名分词。
*/
function parameterTokens(parameters) {
	const tokens = [];
	for (const key of propertiesOf(parameters)) tokens.push(...tokenize(key));
	return tokens;
}
/**
* 读出一个工具参数 schema 的属性名。
*
* @param parameters - 参数 JSON Schema。
* @returns 属性名数组（没有时为 `[]`）。
*/
function propertiesOf(parameters) {
	if (typeof parameters !== "object" || parameters === null) return [];
	const properties = parameters.properties;
	if (typeof properties !== "object" || properties === null) return [];
	return Object.keys(properties);
}
/**
* 参数名里是否存在与查询词**完全相同**的键。
*
* 索引只留了参数名的分词，丢掉了「原始键名」，所以这里在索引项上多存一份原始键名集合，
* 只用于给完全匹配再加一点权重。
*
* @param indexed - 索引项。
* @param term - 查询词。
* @returns 命中时 1，否则 0。
*/
function rawParameterHit(indexed, term) {
	return indexed.parameterNames.has(term) ? 1 : 0;
}
/**
* 把一份清单建成检索索引，并给出每个词的文档频率（用于降噪加权）。
*
* @param entries - 当前清单。
* @returns 索引项与词 → 出现次数。
*/
function buildIndex(entries) {
	const documentFrequency = /* @__PURE__ */ new Map();
	const indexed = [];
	for (const entry of entries) {
		const name = countOf(tokenize(entry.name));
		const description = countOf(tokenize(entry.description));
		const parameters = new Set(parameterTokens(entry.parameters));
		const parameterNames = new Set(propertiesOf(entry.parameters).map((key) => key.toLowerCase()));
		indexed.push({
			entry,
			name,
			description,
			parameters,
			parameterNames
		});
		const seen = /* @__PURE__ */ new Set([
			...name.keys(),
			...description.keys(),
			...parameters
		]);
		for (const token of seen) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
	}
	return {
		indexed,
		documentFrequency
	};
}
/** 统计词频。 */
function countOf(tokens) {
	const counts = /* @__PURE__ */ new Map();
	for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
	return counts;
}
/**
* 一个工具的命中分数。
*
* 三处命中权重递减：名字 > 参数名 > 描述。每个词再乘一个 idf 权重，让 `ticker`、
* `candle` 这类稀有词压过 `get`、`list`、`create` 这类几乎每个工具都有的泛词——否则
* 「看一下 K 线」会被 `get_balance` 抢走（两者都命中 `get`）。
*
* @param indexed - 索引项。
* @param terms - 去重后的查询词。
* @param documentFrequency - 词 → 文档频率。
* @param total - 清单规模。
* @param query - 原始查询（用于整串子串加分）。
* @returns 分数；0 表示不相关。
*/
function scoreOf(indexed, terms, documentFrequency, total, query) {
	if (terms.length === 0) return 1;
	let score = 0;
	for (const term of terms) {
		const inName = indexed.name.get(term) ?? 0;
		const inDescription = indexed.description.get(term) ?? 0;
		const inParameters = indexed.parameters.has(term) ? 1 : 0;
		const exactParameter = Math.max(0, rawParameterHit(indexed, term));
		if (inName === 0 && inDescription === 0 && inParameters === 0) continue;
		const df = documentFrequency.get(term) ?? 1;
		const weight = Math.log(1 + total / (1 + df));
		score += weight * (inName > 0 ? 6 + Math.min(inName, 3) : 0);
		score += weight * (inParameters === 1 ? 3 + exactParameter : 0);
		score += weight * (inDescription > 0 ? 1 + Math.min(inDescription, 2) * .5 : 0);
	}
	const name = indexed.entry.name.toLowerCase();
	const wanted = query.trim().toLowerCase();
	if (wanted.length > 0 && (name === wanted || name.endsWith("__" + wanted))) score += 50;
	else if (wanted.length > 1 && name.includes(wanted)) score += 12;
	return score;
}
/** 截断描述，避免清单输出过长。 */
function clip(text, max = 240) {
	const value = String(text ?? "");
	return value.length <= max ? value : value.slice(0, max - 1) + "…";
}
/** 安全 JSON 化。 */
function safeJson(value) {
	try {
		return JSON.stringify(value);
	} catch {
		return String(value);
	}
}
/** 发现工具名契约：`[list, search, describe, debug?]`。第一个同时用作 Code Mode 标记。 */
const DEFAULT_META_TOOLS = Object.freeze([
	"code_tools_list",
	"code_tools_search",
	"code_tools_describe",
	"code_debug"
]);
/** 默认额外遮蔽的名字前缀。 */
const DEFAULT_HIDDEN_PREFIXES = Object.freeze(["mcp__"]);
/**
* 默认始终原生呈现的名字。
*
* 恒定系统提示词或子代理运行时契约里点名要求直接调用这些工具（大输出预览补读、调度账本查询、
* 进展更新汇报、结构化子代理输出提交，以及 Windows 下替代被撤回 `pwsh` 的 `win_bash`）：
* 遮蔽它们要么让提示词指向模型看不见的名字并触发整批 `UNKNOWN_TOOL` 重跑，要么让会话顶层
* 失去唯一可用的 Shell。若某个工具当前未在宿主/子会话注册，保留在此集合中不会凭空暴露它。
*/
const DEFAULT_NATIVE_TOOLS = Object.freeze([
	"cache_warmup_result",
	"dispatch_ledger",
	"progress_update",
	"structured_output",
	"win_bash"
]);
/**
* 把原始配置归一化。
*
* @param config - 行配置；`null` / 省略表示默认值。
* @returns 冻结的配置与集合。
*/
function createRules(config) {
	const options = normalizeConfig(config);
	return {
		options,
		hidden: /* @__PURE__ */ new Set([...options.hiddenTools, ...options.metaTools]),
		native: /* @__PURE__ */ new Set([...options.nativeTools, options.runToolName])
	};
}
/**
* 校验并冻结一份配置。
*
* @param config - 原始配置。
* @returns 规范化后的只读配置。
*/
function normalizeConfig(config) {
	const source = config ?? {};
	const runToolName = nonEmptyString$1(source.runToolName) ?? "code_run";
	const metaTools = stringList(source.metaTools, DEFAULT_META_TOOLS);
	if (metaTools.length === 0) throw new TypeError("codemode: metaTools must list at least one tool name");
	if (metaTools.includes(runToolName)) throw new TypeError("codemode: metaTools must not repeat the transport name");
	return Object.freeze({
		nativeScope: source.nativeScope !== false,
		hiddenPrefixes: Object.freeze(stringList(source.hiddenPrefixes, DEFAULT_HIDDEN_PREFIXES)),
		nativeTools: Object.freeze(stringList(source.nativeTools, DEFAULT_NATIVE_TOOLS)),
		nativeToolsOnly: source.nativeToolsOnly === true,
		hiddenTools: Object.freeze(stringList(source.hiddenTools, [])),
		metaTools: Object.freeze(metaTools),
		runToolName,
		maxParallelSubCalls: positiveInteger(source.maxParallelSubCalls, 10),
		maxSubCalls: positiveInteger(source.maxSubCalls, 512),
		explicitMaxSubCalls: typeof source.maxSubCalls === "number" && Number.isInteger(source.maxSubCalls) && source.maxSubCalls > 0,
		maxSubCallsPerMinute: positiveInteger(source.maxSubCallsPerMinute, 1024),
		guard: source.guard !== false,
		sdkSection: source.sdkSection !== false,
		debug: source.debug !== false
	});
}
/** 作用域不可用时的空视图。 */
const DISABLED_VIEW = Object.freeze({
	enabled: false,
	globalNames: /* @__PURE__ */ new Set(),
	presetNames: /* @__PURE__ */ new Set()
});
/**
* 判定一个名字是否要从模型清单里剥离。
*
* 顺序：显式例外（`nativeTools` / 传输工具 / 发现工具）→ 显式遮蔽
* （`hiddenTools`）→ 名字前缀 → `nativeToolsOnly` 白名单 → 作用域归属。
*
* 作用域归属只在能确认归属时遮蔽：
*
* - 在全局视图里解析得到 → 全局层注册的，遮蔽；
* - 只在预设视图里解析得到 → 本预设自己注册的，保持原生；
* - 两处都解析不到 → 只可能注册在本预设之下（agent 层），遮蔽。
*
* @param name - 工具名。
* @param rules - 已归一化的规则。
* @param view - 归属视图。
* @returns 要遮蔽时为 `true`。
*/
function isMaskedName(name, rules, view) {
	if (typeof name !== "string" || name.length === 0) return false;
	if (rules.native.has(name)) return false;
	if (rules.hidden.has(name)) return true;
	for (const prefix of rules.options.hiddenPrefixes) if (prefix.length > 0 && name.startsWith(prefix)) return true;
	if (rules.options.nativeToolsOnly) return true;
	if (!rules.options.nativeScope || !view.enabled) return false;
	if (view.globalNames.has(name)) return true;
	if (view.presetNames.has(name)) return false;
	return true;
}
/**
* 汇总被遮蔽的工具。
*
* @param names - 被遮蔽的名字。
* @returns 计数与分组。
*/
function summarizeHidden(names) {
	const groups = /* @__PURE__ */ new Map();
	for (const name of names) {
		const mcp = name.startsWith("mcp__") ? name.split("__")[1] : void 0;
		const namespace = mcp !== void 0 && mcp.length > 0 ? mcp : "plugin";
		const kind = mcp !== void 0 && mcp.length > 0 ? "mcp" : "plugin";
		const key = kind + ":" + namespace;
		const entry = groups.get(key);
		if (entry === void 0) groups.set(key, {
			namespace,
			kind,
			count: 1
		});
		else entry.count += 1;
	}
	const namespaces = [...groups.values()].sort((left, right) => right.count - left.count || left.namespace.localeCompare(right.namespace));
	return {
		total: names.length,
		namespaces
	};
}
/**
* 生成 `tools:sdk` 段的正文。
*
* ## 恒定契约
*
* 这段正文**只**依赖入参里的工具名与部署级的 `language` / `programFormat` / native 白名单
* 配置。它刻意不含遮蔽工具的数量、namespace 分布、会话 id 或时间，因此同一部署下逐字节恒定：
* 挂载或卸载 MCP 服务端不会改写它，前缀缓存不会因为它失效。
*
* 结果形状索引（`read` / `glob` / `grep` … 的顶层字段）也**必须是静态的**：它照抄自各工具
* 声明过的 output schema，不读活 catalog。按 catalog 生成会让「挂一个 MCP 服务端」改写系统
* 提示词首段，正好毁掉这一层要保住的前缀缓存。
*
* @param input - 传输工具名、发现工具名、程序形态与部署级 native 白名单。
* @returns 说明段正文。
*/
function buildCodemodeSectionText(input) {
	const python = input.language === "python";
	const retained = input.programFormat === "repl" || input.programFormat === "scoped-repl" || input.programFormat === "script";
	const listTool = input.metaTools[0] ?? "code_tools_list";
	const searchTool = input.metaTools[1] ?? "code_tools_search";
	const describeTool = input.metaTools[2] ?? "code_tools_describe";
	const run = input.runToolName;
	const example = python ? [
		"```py",
		"# standard tools and hidden tools alike",
		"import asyncio",
		"found = await tools.glob({\"pattern\": \"src/**/*.ts\"})",
		"pages = await asyncio.gather(*(tools.read({\"file_path\": p}) for p in found[\"paths\"]))",
		"[l[\"text\"] for page in pages for l in page[\"lines\"] if \"TODO\" in l[\"text\"]]",
		"```"
	] : [
		"```js",
		"// standard tools and hidden tools alike",
		"const { paths } = await tools.glob({ pattern: \"src/**/*.ts\" })",
		"const pages = await Promise.all(paths.map((p) => tools.read({ file_path: p })))",
		retained ? "pages.flatMap((r) => r.lines.filter((l) => l.text.includes(\"TODO\")).map((l) => l.text))" : "return pages.flatMap((r) => r.lines.filter((l) => l.text.includes(\"TODO\")).map((l) => l.text))",
		"```"
	];
	const nativeNames = [run, ...(input.nativeTools ?? []).filter((name) => name !== run)];
	const nativeOnly = input.nativeToolsOnly === true;
	const introduction = nativeOnly ? "This session runs in Code Mode with a native whitelist: " + nativeNames.map((name) => "`" + name + "`").join(", ") + ". Every other registered tool—including MCP tools, external plugin tools, and non-whitelist tools owned by this preset—is program-only. Reach them through `tools.<name>(...)` inside " + run + "." : "This session runs in Code Mode. The tools in your tool list are called directly, exactly as usual. A second, larger set of tools is deliberately **not** in your context: every MCP tool, and every tool contributed by a plugin outside this preset. Reach them from inside " + run + ".";
	const commonProgramTools = [
		"read",
		"glob",
		"grep",
		"edit",
		"write",
		"read_image",
		"ask_user_question",
		"subagent",
		"win_bash"
	].filter((name) => !nativeNames.includes(name));
	const whitelistGuidance = nativeOnly ? ["Whenever another instruction names a non-whitelist tool, it means the corresponding `tools.<name>(...)` call inside " + run + ", never a top-level call." + (commonProgramTools.length > 0 ? " Common mappings: " + commonProgramTools.map((name) => "`" + name + "` → `tools." + name + "`").join(", ") + "." : "")] : [];
	return [
		"## Code Mode",
		"",
		introduction,
		"",
		...whitelistGuidance,
		...whitelistGuidance.length > 0 ? [""] : [],
		"### Calling tools from a program",
		"",
		...example,
		"",
		python ? retained ? "- A retained Python REPL: top-level await and a final expression. Its variables and imported modules survive into your later programs in this session." : "- Async Python program: top-level await works; print or evaluate a final expression to produce output." : retained ? "- A retained TypeScript REPL: top-level declarations, await, and a final expression. Its variables and imported modules survive into your later programs in this session." : "- Erasable TypeScript, run as the body of an async function: top-level await and return work.",
		!python && retained ? "- Only what you pass to inspect(...values) (or a sole final expression when nothing was inspected) reaches the conversation; every intermediate result stays in the program, so filter and aggregate there. Never write a top-level `return` (an early `return` inside `if` is a SyntaxError in the REPL)." : "- Only what you inspect(...values), return, or console.log reaches the conversation; every intermediate result stays in the program, so filter and aggregate there instead of returning raw payloads.",
		"- File, search, and shell tool results are named-field objects, never bare strings — read the field, not the envelope (`job_list` and `list_agents` are the only bare arrays):",
		"  `read` → `{ path, offset, lines: [{ number, text }], totalLines }` · `glob` → `{ root, paths }` · `grep` → `{ matches: [{ path, lineNumber, line }] }` · `edit` → `{ path, before, after }` · `write` → `{ path, operation, before, after }` · `win_bash` → `{ stdout, stderr, exitCode }` · `web_fetch` → `{ url, statusCode, body, truncated }` · `job_output` → `{ text, job }` · `read_image` → `{ path, image }` · `skill` → `{ name, content }` · `subagent` → `{ kind, name }`.",
		python ? "- Read the field: `page[\"lines\"]`, `match[\"text\"]`. Calling `.split()`, `.splitlines()` or `in` on the envelope itself is always wrong." : "- Read the field: `r.lines.map((l) => l.text)`. Calling `.map`, `.filter`, `.split` or `in` on the envelope itself is always wrong.",
		"- Anything not listed above (MCP tools, hidden plugin tools) answers with its **declared output schema**: call `" + describeTool + "({ name })` and read the top-level keys before picking a field. One discovery call is far cheaper than the `TypeError` that loses the whole program.",
		"- Discovery returns whole objects too: `" + listTool + "` answers `{ tools: [{ name, description, namespace }] }`, `" + searchTool + "` answers `{ tools: [{ name, namespace, description, parameters, output? }], fallback? }`, and `" + describeTool + "` answers `{ found, name?, namespace?, description?, parameters?, output? }`.",
		!python && retained ? "- Tool argument objects and evaluated values must be lossless JSON: **never leave `undefined` in an object property value** — `{ a: x.opt }` fails the call when `x.opt === undefined`. Omit the key, write `x.opt ?? null`, or inspect it with `inspect(x)`." : "- Tool argument objects and `return` values must be lossless JSON: **never leave `undefined` in an object property value** — `{ a: x.opt }` fails the call when `x.opt === undefined`. Omit the key, write `x.opt ?? null`, or print it with `inspect` / `console.log`.",
		"- Parameter keys: `read`, `edit`, `write`, and `read_image` take `file_path` (not `path`); `glob` and `grep` take `path`; `win_bash` takes `workdir` (not `cwd`).",
		...python ? [] : [
			"- Paths and regexes: write a Windows path with forward slashes (`C:/Users/...`) or wrap it in `String.raw`; a literal `C:\\Users` inside an ordinary string is read as the escape `\\U` and the program never starts (`Expected unicode escape`). Regex backslashes (`\\d`, `\\.`) have the same trap — double them or use `String.raw`.",
			...retained ? ["- Modules in the retained REPL: CommonJS `require` / `module` and host packages like `import('vscode')` are unavailable; dynamic `await import('./src/x.ts')` resolves relative to the session's initial working directory (whereas `process.cwd()` and relative file paths follow the current session directory on each call).", "- Retained REPL scope: each call copies prior top-level bindings into a fresh scope (mutating an object persists; reassigning a primitive only updates that call's copy). Either use a copied name or redeclare it — never self-reference in `let x = x + 1`, avoid `var` inside blocks, and never declare `__$binding_*` identifiers."] : ["- A program is not a module: `import('./src/x.ts')` and `import('vscode')` cannot resolve — the program runs in a fresh process with no module graph. Read files with `tools.read`; `await import('node:fs')` works only for Node built-ins."],
			"- `process.env` is empty inside the program: `os.tmpdir()` and credentialed CLIs (`gh`, `git`, `npm`) spawned via `node:child_process` miss `TEMP`, `HOME`, `APPDATA`, and auth tokens. Run shell and CLI commands through `await tools.win_bash({ command })` instead."
		],
		"- Prefer batching multi-step read/search chains inside one " + run + " program instead of issuing many sequential single-tool turns.",
		"- Independent read-only calls may overlap under Promise.all; mutating calls run alone, in submission order.",
		"- A failed sub-call rejects; try/catch or Promise.allSettled it to keep the calls that succeeded. Completed calls are real side effects and are not rolled back.",
		"",
		"### Discovery API (callable from inside a program)",
		"",
		"- tools." + listTool + "({ namespace? }) - every callable tool as { name, description, namespace }, hidden ones included.",
		"- tools." + searchTool + "({ query, limit?, namespace? }) - ranked matches with their full parameter schemas and output schema when the tool declares one; the intended first step. Query with the English keywords the tool is likely named and described with (tool names and descriptions are English); a phrase in another language is only matched literally.",
		"- tools." + describeTool + "({ name }) - one tool description, its complete parameter schema, and its output schema when declared.",
		"",
		"If a hidden tool name is called directly instead of from a program, the call is refused and the refusal names the discovery call to make."
	].join("\n");
}
/** 一个非空字符串，或 `undefined`。 */
function nonEmptyString$1(value) {
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
/** 名字列表：省略时用缺省值，拒绝非字符串项与重复项。 */
function stringList(value, fallback) {
	if (value === void 0 || value === null) return [...fallback];
	if (!Array.isArray(value)) throw new TypeError("codemode: expected an array of tool names");
	const out = [];
	for (const entry of value) {
		const name = nonEmptyString$1(entry);
		if (name === void 0) throw new TypeError("codemode: tool names must be non-empty strings");
		if (!out.includes(name)) out.push(name);
	}
	return out;
}
/** 正整数，越界或非法时用缺省值。 */
function positiveInteger(value, fallback) {
	if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) return fallback;
	return value;
}
//#endregion
//#region src/host/codemode/executor.ts
/**
* Code Mode 的工具执行器：本包遮蔽与拒绝的唯一接缝。
*
* ## 为什么是 executor
*
* DSH 0.2.2 把「模型看到的工具清单」的归属权从 `system-prompt/assemble` 瀑布搬到了
* per-scope `ToolExecutor`：注册表向当前作用域选中的 executor 要 schema，所以
* `describe()` 就是请求面。它同时解决了归属问题——executor **按作用域链选择**，只有挂
* 在本预设里的这一份会服务本预设的会话，因此不需要判断「这个 agent 是不是我的」。
*
* 三件事：
*
* 1. `describe()` 丢掉一切不该出现在模型清单里的名字，其余交给原生 executor 投影；
* 2. `sections` 提供**恒定**的 Code Mode 说明段（见 rules.ts 的恒定契约）；
* 3. `execute()` 在派发**之前**拒绝模型对被遮蔽名字的直接调用，其余整批委托给原生
*    executor——委托而不是重写，是因为手写 pre-policy / 审批 / around-dispatch /
*    post-execute 管线正是插件静默丢策略的方式。
*
* ## 程序内子调用怎么与模型直呼区分
*
* 批量 `execute()` 的入参没有 `parent` 字段（执行令牌由注册表自己的管线铸造，插件
* 造不出来），所以传输层把自己持有的 `AbortSignal` 打上 {@link NESTED_MARK}，并让子调用 id
* 形如 `<outer>:ptc:<n>`。signal 是模型无法伪造的对象，call id 不可改，两个标记互为兜底。
*
* @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/executor
*/
/** 传输层打在 AbortSignal 上的嵌套标记。 */
const NESTED_MARK = Symbol.for("dsh-chatgpt-subscription.codemode.nested");
/** 子调用 id 里的一段：`<outer>:ptc:<n>`，与内核自己的命名一致。 */
const NESTED_CALL_ID_MARKER = ":ptc:";
/**
* 给一个 signal 打上嵌套标记。
*
* @param signal - 传给 `tools.execute()` 的那一个 signal。
* @returns 同一个 signal（便于链式使用）。
*/
function markNested(signal) {
	if (signal === void 0) return void 0;
	try {
		Object.defineProperty(signal, NESTED_MARK, {
			value: true,
			enumerable: false,
			configurable: true
		});
	} catch {}
	return signal;
}
/**
* 判断一批调用是不是来自程序内部。
*
* @param call - 批里的一条调用（结构探测）。
* @param batchSignal - 批级 signal（`tools.execute()` 只收一份，注册表会复制给每条执行）。
* @returns 来自程序内部时为 `true`。
*/
function isNestedCall(call, batchSignal) {
	if (isMarked(batchSignal)) return true;
	if (typeof call !== "object" || call === null) return false;
	if (isMarked(call.signal)) return true;
	const id = call.id;
	return typeof id === "string" && id.includes(":ptc:");
}
/** 一个值是否带着本包的嵌套标记。 */
function isMarked(value) {
	return typeof value === "object" && value !== null && value[NESTED_MARK] === true;
}
/**
* 造一个 Code Mode 执行器。
*
* @param ctx - 本包的行上下文（读取系统提示段的排序位）。
* @param rules - 已归一化的规则。
* @param hooks - 归属视图、说明段与委托目标。
* @returns 执行器。
*/
function createCodemodeExecutor(ctx, rules, hooks) {
	const sectionOrder = sectionOrderOf(ctx);
	const sections = rules.options.sdkSection ? [{
		name: "tools:sdk",
		order: sectionOrder,
		interpolate: false,
		text: () => hooks.sectionText()
	}] : [];
	const visibleNames = /* @__PURE__ */ new Set();
	return {
		sections,
		describe(tools) {
			hooks.onCatalog?.(tools ?? []);
			const view = hooks.view();
			const visible = [];
			const masked = [];
			visibleNames.clear();
			for (const tool of tools ?? []) {
				const name = nameOf(tool);
				if (name === void 0) continue;
				if (isMaskedName(name, rules, view)) masked.push(name);
				else {
					visible.push(tool);
					visibleNames.add(name);
				}
			}
			hooks.onDescribe?.({
				visible: [...visibleNames],
				masked
			});
			return hooks.delegate.describe(visible);
		},
		async execute(input) {
			const calls = Array.isArray(input?.calls) ? input.calls : [];
			const denials = /* @__PURE__ */ new Map();
			if (rules.options.guard) for (let index = 0; index < calls.length; index += 1) {
				const reason = denialFor(calls[index], rules, hooks, input?.signal);
				if (reason !== void 0) denials.set(index, reason);
			}
			if (denials.size === 0) return hooks.delegate.execute(input);
			return {
				results: calls.map((call, index) => {
					const callId = idOf(call) ?? "call-" + String(index);
					const reason = denials.get(index) ?? "This call was not run: the batch also contained a call that is not part of this session tool list. Re-issue it on its own.";
					return {
						callId,
						result: {
							isError: true,
							error: {
								name: "ToolNotFoundError",
								code: "UNKNOWN_TOOL",
								message: reason
							},
							content: [{
								type: "text",
								text: "Error: " + reason
							}]
						}
					};
				}),
				additionalContexts: [],
				concluded: false
			};
		},
		...typeof hooks.reset === "function" ? { async reset(agent) {
			await hooks.reset(agent);
		} } : {}
	};
}
/**
* 一条模型直呼调用的拒绝理由，或 `undefined` 表示放行。
*
* @param call - 批里的一条调用。
* @param rules - 已归一化的规则。
* @param hooks - 归属视图与说明段。
* @param batchSignal - 批级 signal。
* @returns 拒绝理由或 `undefined`。
*
* 判定不读「本步可见名清单」：那份集合是**执行器级**的，多个会话并发时会被后一次 describe
* 覆盖，用它放行等于给另一个会话开一个不该开的口子。这里只按名字自身的归属判一次。
*/
function denialFor(call, rules, hooks, batchSignal) {
	if (typeof call !== "object" || call === null) return void 0;
	const name = call.name;
	if (typeof name !== "string" || name.length === 0) return void 0;
	if (isNestedCall(call, batchSignal)) return void 0;
	if (name === rules.options.runToolName) return void 0;
	if (!isMaskedName(name, rules, hooks.viewForName(name))) return void 0;
	if (rules.options.metaTools.includes(name)) return "The discovery tool \"" + name + "\" is callable only from inside " + rules.options.runToolName + ": run a program and call await tools." + name + "(...) there.";
	const searchTool = rules.options.metaTools[1] ?? rules.options.metaTools[0] ?? "code_tools_search";
	return "The tool \"" + name + "\" is not part of this session tool list. In Code Mode, tools this preset does not own (MCP servers, plugins outside the preset) are reachable only from inside " + rules.options.runToolName + ": call tools." + searchTool + "({ query: \"...\" }) there to discover it, then call it by exact name.";
}
/** 读一段工具定义的 ``name``。 */
function nameOf(tool) {
	if (typeof tool !== "object" || tool === null) return void 0;
	const name = tool.name;
	return typeof name === "string" && name.length > 0 ? name : void 0;
}
/** 读一条调用的 id。 */
function idOf(call) {
	if (typeof call !== "object" || call === null) return void 0;
	const id = call.id;
	return typeof id === "string" && id.length > 0 ? id : void 0;
}
/** 取 `tools:sdk` 的排序位；取不到时退回 5000（内核 TOOLS_SDK 的默认位）。 */
function sectionOrderOf(ctx) {
	try {
		const order = (ctx?.get?.("systemPrompt"))?.getSectionOrder?.("TOOLS_SDK");
		return typeof order === "number" && Number.isFinite(order) ? order : 5e3;
	} catch {
		return 5e3;
	}
}
//#endregion
//#region src/host/codemode/transport.ts
/**
* Code Mode 的程序传输工具 `code_run`。
*
* 工具名不是 `run_code`：那个名字被内核保留（`tools.register()` 会抛错），所以本包
* 用自己的名字注册同一件事——把模型写的一段程序交给 `ctx.ptcRuntime` 执行，程序里的每次
* `tools.<name>(args)` 都是一次真实的工具调用。
*
* ## 与内核 PTC `run_code` 对齐的使用配置
*
* 1. **运行时感知 Schema**：按 `ptcRuntime` 的语言（TypeScript / Python）、程序形态
*    （`function-body` / 常驻 REPL）、超时预算（`defaultMs` / `maxMs`）与沙箱支持动态投影
*    描述和参数（含单次提权的 `sandbox_permissions` + `justification`）；同一部署下静态恒定，
*    不会扰动前缀缓存。
* 2. **完整子调用调度与上下文转发**：只读并发上限受 `maxParallelSubCalls` 约束，写类调用等待
*    在飞调用排空后独占执行；程序结算时中止悬空请求并等待已启动子调用落盘；子调用产生的图片块、
*    `additionalContexts` 与 `concludesTurn` 原样转交给外层步骤。
* 3. **展示元数据与输出格式化**：声明 `presentCall` 与 `output.presentationMeta`（记录语言），
*    深层 JSON 结果控制缩进上限，失败时保留已捕获输出与沙箱诊断信息。
*
* @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/transport
*/
/**
* 本次程序运行看到的工具清单快照。
*
* 绑定函数在程序开始那一刻按当时的清单建好，此后程序内**只能**调这份清单里的名字。检索却
* 读的是执行器级的“最新清单”：同一预设下主代理与子代理并发时，另一个会话的一次装配就会把
* 它覆盖掉，于是程序可能搜到一个自己调不到的名字（`tools.xxx is not a function`）。
*
* 用 AsyncLocalStorage 把快照挂到这次运行上，程序内的检索与绑定因此读同一份清单：搜得到
* 就调得动，调不到就搜不到。
*/
const catalogScope = new AsyncLocalStorage();
/**
* 读当前程序运行的清单快照。
*
* @returns 程序运行期间是这次运行的快照；程序之外为 `undefined`。
*/
function currentCatalogSnapshot() {
	return catalogScope.getStore();
}
/** 传输工具名（与 {@link DEFAULT_RUN_TOOL_NAME} 一致，导出方便测试引用）。 */
const TRANSPORT_TOOL_NAME = "code_run";
/** 进展汇报工具名：融合参数里救回来的简报用它补发。 */
const PROGRESS_UPDATE_TOOL = "progress_update";
/** 允许单次提权的目标沙箱模式（对齐 `@deepseek-ai/dsh-sandbox` 的 `ESCALATION_TARGETS`）。 */
const ESCALATION_TARGETS = Object.freeze(["workspace-write", "danger-full-access"]);
/**
* 子调用配额耗尽时的宿主中止原因（对齐 `@deepseek-ai/dsh-tool-executor-ptc` 的 `ToolCallLimitExceededError`）。
*
* 超出的那一次调用不会派发；结算阶段识别此错误并保留完整诊断，防止常驻模式下的泛化取消文案吞掉真实原因。
*/
var ToolCallLimitExceededError = class extends Error {
	constructor(limit, callNumber, callsPerMinute, runToolName = TRANSPORT_TOOL_NAME) {
		super(`${runToolName} exceeded its limit of ${String(limit)} tool calls (${String(callsPerMinute)} per minute of its timeout); call ${String(callNumber)} was not dispatched. The ${runToolName} program may contain an infinite loop. Check loop termination or split the work into smaller ${runToolName} calls.`);
		this.name = "ToolCallLimitExceededError";
	}
};
/**
* 程序运行自身失败时抛出的结构化错误（对齐内核 `CodeRunFailedError`，`code: 'CODE_RUN_FAILED'`）。
*/
var CodeRunFailedError = class extends HarnessError {
	constructor(message, options) {
		super(message, "CODE_RUN_FAILED", options);
		this.name = "CodeRunFailedError";
	}
};
/**
* 常驻环境重置不支持或失败时抛出的结构化错误（对齐内核 `CodeResetFailedError`，`code: 'CODE_RESET_FAILED'`）。
*/
var CodeResetFailedError = class extends HarnessError {
	constructor(message) {
		super(message, "CODE_RESET_FAILED");
		this.name = "CodeResetFailedError";
	}
};
/**
* Code Mode 参数校验失败（对齐 `@deepseek-ai/dsh-tools` 的 `ToolArgsError`，`code: 'INVALID_ARGS'`）。
*/
var CodemodeArgsError = class extends HarnessError {
	violations;
	constructor(message) {
		super(message, "INVALID_ARGS");
		this.name = "ToolArgsError";
		this.violations = [message];
	}
};
/**
* Code Mode 缺少必须宿主上下文时抛出的结构化错误（对齐 `@deepseek-ai/dsh-tools` 的 `ToolContextUnavailableError`）。
*/
var CodemodeContextUnavailableError = class extends HarnessError {
	constructor(message, options) {
		super(message, "TOOL_CONTEXT_UNAVAILABLE", options);
		this.name = "ToolContextUnavailableError";
	}
};
/**
* 单次沙箱提权未获准时抛出的结构化错误（对齐 `@deepseek-ai/dsh-sandbox` 的 `SandboxEscalationError`）。
*/
var SandboxEscalationError = class extends HarnessError {
	code;
	constructor(message, code) {
		super(message, code);
		this.name = "SandboxEscalationError";
		this.code = code;
	}
};
/** 与内核 `run_code` 一致的 `description` 参数说明。 */
const DESCRIPTION_PARAM_DESCRIPTION = "Clear, concise description of what this program does in active voice, 5-10 words (shown in the UI). Examples: \"Count TODO markers across packages\"; \"Read failing test and its fixture\"; \"Rename config key in every cordis.yml\".";
/** 与 `@deepseek-ai/dsh-ptc-runtime` 的 `PTC_IMAGE_TAG` 对齐的跨包协议符号。 */
const PTC_IMAGE_TAG = Symbol.for("dsh.ptc.image");
/**
* 程序内一等公民图片句柄（协议兼容 `@deepseek-ai/dsh-ptc-runtime` 的 `PtcImage`）。
*
* `ptc-runtime-node` 的 `encodeWireValue` 通过 `Symbol.for('dsh.ptc.image') === true` + `path` + `attachment`
* 判定图片句柄并在 worker 侧还原为 `PtcImage` 实例，使程序可读 `.path` / `.width` / `.height` 并传给 `inspect(img)`。
*/
var PtcImageLike = class {
	[PTC_IMAGE_TAG] = true;
	path;
	attachment;
	constructor(path, attachment) {
		this.path = path;
		this.attachment = attachment;
	}
	get attachmentId() {
		return this.attachment.attachmentId;
	}
	get mediaType() {
		return this.attachment.mediaType;
	}
	get width() {
		return this.attachment.width;
	}
	get height() {
		return this.attachment.height;
	}
};
/** 判定一个值是否为合法的 `ImageAttachmentRef`。 */
function isImageAttachmentRefLike(value) {
	if (typeof value !== "object" || value === null) return false;
	const candidate = value;
	return candidate["kind"] === "image-attachment" && typeof candidate["attachmentId"] === "string" && candidate["attachmentId"].length > 0 && typeof candidate["mediaType"] === "string" && candidate["mediaType"].length > 0 && typeof candidate["width"] === "number" && Number.isInteger(candidate["width"]) && candidate["width"] > 0 && typeof candidate["height"] === "number" && Number.isInteger(candidate["height"]) && candidate["height"] > 0 && typeof candidate["byteLength"] === "number" && Number.isInteger(candidate["byteLength"]) && candidate["byteLength"] > 0;
}
function buildFlavor(languageName, execution) {
	return {
		description: `Execute a ${languageName} program against the available tools. Takes two required arguments: \`code\`, ${execution.programDescription}, and \`description\`, a short summary of what the program does. Call tools as \`await tools.name(args)\`. ${execution.outputInstruction} Image-bearing subtool results are attached after the run.`,
		codeDescription: execution.codeDescription
	};
}
const TYPESCRIPT_REPL_FLAVOR = buildFlavor("TypeScript", {
	programDescription: "the program to execute",
	outputInstruction: "Curate the program output.",
	codeDescription: "The TypeScript program to execute, following this tool's execution instructions."
});
const TYPESCRIPT_FUNCTION_FLAVOR = buildFlavor("TypeScript", {
	programDescription: "the BODY of an async function (erasable syntax only; top-level `await` and `return` work)",
	outputInstruction: "Only what you print or return is program output — curate it.",
	codeDescription: "The program: the body of an async TypeScript function."
});
const PYTHON_FLAVOR = buildFlavor("Python", {
	programDescription: "the program to execute",
	outputInstruction: "Curate the program output.",
	codeDescription: "The Python program to execute, following this tool's execution instructions."
});
function isReplFormat(programFormat) {
	return programFormat === "repl" || programFormat === "scoped-repl" || programFormat === "script";
}
function resolveFlavor(runtime) {
	if (runtime?.language === "python") return PYTHON_FLAVOR;
	if (runtime?.language === "typescript" && isReplFormat(runtime.programFormat)) return TYPESCRIPT_REPL_FLAVOR;
	return TYPESCRIPT_FUNCTION_FLAVOR;
}
function escalationGuidance(sandboxMode) {
	return sandboxMode === void 0 ? "" : " A sandbox escalation approves this complete program for one execution only. Nested tools retain their own policies and approvals. Request wider access only after evidence of a denial. Earlier effects may already have completed: inspect them before explicitly retrying. Programs are never replayed automatically.";
}
function buildTransportDescription(runtime) {
	const flavor = resolveFlavor(runtime);
	const instructions = typeof runtime?.executionInstructions === "string" && runtime.executionInstructions.length > 0 ? ` ${runtime.executionInstructions}` : "";
	return flavor.description + instructions + " Each program starts in the Session's current directory. Running programs keep their initial directory." + escalationGuidance(runtime?.sandboxMode);
}
function buildTransportParameters(runtime) {
	const flavor = resolveFlavor(runtime);
	const timeoutDescription = runtime?.timeout !== void 0 ? `Positive elapsed-time budget in milliseconds, including nested tool and approval waits. Default ${String(runtime.timeout.defaultMs)}; capped at ${String(runtime.timeout.maxMs)}. Zero does not disable the deadline.` : "Positive elapsed-time budget in milliseconds, capped by the runtime maximum.";
	const properties = {
		code: {
			type: "string",
			description: flavor.codeDescription
		},
		description: {
			type: "string",
			description: DESCRIPTION_PARAM_DESCRIPTION
		},
		timeoutMs: {
			type: "number",
			description: timeoutDescription
		}
	};
	if (runtime?.sandboxMode !== void 0) {
		properties["sandbox_permissions"] = {
			type: "string",
			enum: [...ESCALATION_TARGETS],
			description: "Wider sandbox mode for this complete program execution; requires justification and approval."
		};
		properties["justification"] = {
			type: "string",
			description: "Reason this complete program needs wider access, shown to the user for approval. Use the language of the user’s current request."
		};
	}
	return {
		type: "object",
		additionalProperties: false,
		required: ["code", "description"],
		properties
	};
}
/**
* 造 `code_run` 的工具定义。
*
* @param host - 运行环境句柄。
* @param rules - 已归一化的规则。
* @returns 可直接交给 `ctx.tools.register()` 的原始定义。
*/
function createTransportDefinition(host, rules) {
	const runToolName = rules.options.runToolName;
	const inspections = /* @__PURE__ */ new WeakMap();
	const structuredOutputs = /* @__PURE__ */ new WeakMap();
	const definition = {
		name: runToolName,
		description: buildTransportDescription(void 0),
		parameters: buildTransportParameters(void 0),
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				required: ["logs"],
				properties: {
					logs: {
						type: "array",
						items: { type: "string" }
					},
					result: {},
					sandbox: {
						type: "object",
						additionalProperties: false,
						required: ["mode", "denied"],
						properties: {
							mode: { type: "string" },
							denied: { type: "boolean" },
							enforcement: {
								type: "string",
								enum: ["full", "partial"]
							}
						}
					}
				}
			},
			render: (_args, value) => {
				const structured = typeof value === "object" && value !== null ? structuredOutputs.get(value) : void 0;
				if (structured !== void 0) return renderStructuredOutputBlocks(structured, value.result, value.sandbox, host.runtime()?.sandboxMode, runToolName);
				const parts = [(value.logs ?? []).join("\n"), value.result === void 0 ? "" : renderProgramValue(value.result)].filter((part) => part.length > 0);
				if (value.sandbox?.enforcement === "partial") parts.push("File sandbox enforcement is partial on this host.");
				if (value.sandbox?.denied === true) parts.push("The " + value.sandbox.mode + " file sandbox denied an operation." + escalationGuidance(host.runtime()?.sandboxMode));
				return [{
					type: "text",
					text: parts.length > 0 ? parts.join("\n") : "(" + runToolName + " completed with no output)"
				}];
			},
			presentationMeta: () => {
				return { language: host.runtime()?.language === "python" ? "python" : "typescript" };
			}
		},
		projectContent(exec, toolResult) {
			if (typeof exec !== "object" || exec === null) return void 0;
			const inspection = inspections.get(exec);
			if (inspection === void 0) return void 0;
			inspections.delete(exec);
			if (inspection.appendToError === true) return [...typeof toolResult === "object" && toolResult !== null && Array.isArray(toolResult.content) ? toolResult.content : [], ...inspection.blocks];
			return [...inspection.blocks];
		},
		presentCall(args) {
			try {
				const input = readArguments(args);
				return {
					card: "generic",
					title: input.description,
					kind: "execute",
					rawInput: input.code
				};
			} catch {
				return;
			}
		},
		async execute(args, exec) {
			const input = readArguments(args);
			const runtime = host.runtime();
			if (runtime === void 0) throw new CodemodeContextUnavailableError("codemode: no PTC runtime is mounted (ctx.ptcRuntime); the program transport is unavailable");
			if (input.timeoutMs !== void 0 && runtime.timeout !== void 0 === false && isStrictTimeoutUnsupported(runtime)) throw new CodemodeArgsError("timeoutMs is not available for this PTC runtime");
			const hasRawEscalation = input.rawSandboxPermissions !== void 0 || input.rawJustification !== void 0;
			if (hasRawEscalation && isStrictSandboxUnsupported(runtime)) throw new CodemodeArgsError("sandbox_permissions and justification are not available for this PTC runtime");
			const prevalidatedEscalation = hasRawEscalation && runtime.sandboxMode !== void 0 ? validateEscalationArgs(input.rawSandboxPermissions, input.rawJustification) : void 0;
			await host.awaitPredecessors?.(exec.agent, exec.signal);
			const catalog = host.catalog(exec.agent, exec.toolSet);
			const runController = new AbortController();
			const onOuterAbort = () => {
				runController.abort(exec.signal.reason);
			};
			if (exec.signal.aborted) runController.abort(exec.signal.reason);
			else exec.signal.addEventListener("abort", onOuterAbort, { once: true });
			const nestedSignal = markNested(runController.signal) ?? runController.signal;
			if (input.narration !== void 0) await forwardNarration(host, input.narration, exec, nestedSignal);
			const owner = host.stateOwner(exec.agent);
			let maxSubCalls = rules.options.maxSubCalls;
			let attempts = 0;
			const deferredProgramImages = [];
			const lane = createCommitLane(rules.options.maxParallelSubCalls, () => runController.signal.aborted);
			const definitions = /* @__PURE__ */ new Map();
			for (const entry of catalog) definitions.set(entry.name, entry);
			const functions = Object.create(null);
			for (const entry of catalog) {
				if (entry.name === runToolName) continue;
				const invoke = async (rawArgs) => {
					if (runController.signal.aborted) throw new Error(runToolName + " run is over; " + entry.name + " not dispatched");
					const n = ++attempts;
					if (n > maxSubCalls) {
						const limitErr = new ToolCallLimitExceededError(maxSubCalls, n, rules.options.maxSubCallsPerMinute, runToolName);
						runController.abort(limitErr);
						throw limitErr;
					}
					const { dispatched: parsed, logged: loggedArgs } = normalizeSubCallArgsPair(definitions.get(entry.name), rawArgs);
					const callId = String(exec.callId) + NESTED_CALL_ID_MARKER + String(n);
					const dispatchLog = createDispatchLog(exec.agent, {
						rootCallId: rootCallIdOf(String(exec.callId)),
						parentCallId: String(exec.callId),
						subCallId: callId,
						name: entry.name,
						arguments: loggedArgs
					});
					return lane.schedule({
						classify: () => isConcurrencySafe(definitions.get(entry.name), parsed) ? "parallel" : "exclusive",
						start() {
							dispatchLog.start();
						},
						body: async () => await host.callTool({
							name: entry.name,
							args: parsed,
							callId,
							signal: nestedSignal,
							agent: exec.agent,
							toolSet: exec.toolSet
						}),
						/**
						* 提交阶段：按**提交顺序**逐条执行，落在会话里的副作用因此与提交顺序一致。
						*
						* 对齐内核 `ptc.ts:537-634`：延迟上下文（图片与 `additionalContexts`）与 `concludeTurn`
						* 按提交顺序同步生效后，**立刻**向程序返回子调用结果，避免慢速日志落盘监听器阻塞程序
						* 后续执行；`shapeDispatchLog` 与 `tool/ptc-dispatch` 事件通过带背压的有序 `logWork`
						* 队列异步结算，并在 `lane.drain()` 中完整排空。
						*/
						commit(parked, enqueueLog) {
							if (!parked.ok) {
								enqueueLog(async () => {
									dispatchLog.settle({ error: messageOf$2(parked.error) });
								});
								throw parked.error;
							}
							const outcome = parked.value;
							const isError = outcome.error !== void 0;
							let programImageValue;
							if (!isError && (entry.name === "read_image" || entry.name === "cua") && runtime.language !== "python" && typeof host.programImage === "function" && Array.isArray(outcome.content)) {
								const imageRef = firstImageAttachmentOf(outcome.content);
								if (imageRef !== void 0) {
									const fallbackPath = isRecord(outcome.value) && typeof outcome.value["path"] === "string" ? outcome.value["path"] : isRecord(parsed) && typeof parsed["file_path"] === "string" ? parsed["file_path"] : void 0;
									programImageValue = host.programImage(imageRef, fallbackPath);
									if (programImageValue !== void 0) deferredProgramImages.push({
										attachmentId: imageRef.attachmentId,
										content: outcome.content
									});
								}
							}
							if (!isError && programImageValue === void 0 && Array.isArray(outcome.content) && hasImageBlock(outcome.content)) {
								const imageMsg = host.createImageContext?.(outcome.content);
								if (imageMsg !== void 0) exec.deferContext?.(imageMsg);
							}
							if (Array.isArray(outcome.additionalContexts)) for (const contextMsg of outcome.additionalContexts) exec.deferContext?.(contextMsg);
							if (!isError && outcome.concluded === true) exec.concludeTurn?.();
							enqueueLog(async () => {
								const content = await shapeDispatchContent(host, {
									agent: exec.agent,
									name: entry.name,
									arguments: loggedArgs,
									isError,
									content: clipContent(outcome.content)
								});
								dispatchLog.settle({
									...outcome,
									content
								});
							});
							if (runController.signal.aborted) throw new Error(runToolName + " run is over; " + entry.name + " result discarded");
							if (outcome.error !== void 0) throw new Error(outcome.error);
							if (programImageValue !== void 0) return programImageValue;
							return outcome.value !== void 0 ? outcome.value : outcome.text ?? null;
						},
						abandon() {
							throw new Error(runToolName + " run is over; " + entry.name + " tool call abandoned");
						}
					});
				};
				Object.defineProperty(functions, entry.name, {
					enumerable: true,
					configurable: true,
					writable: true,
					value: invoke
				});
			}
			try {
				/**
				* 跑一次程序：每次重取会话授权，因为重试发生在策略变更之后。
				*
				* 单次沙箱提权（`sandbox_permissions`）只在第一次进入前审批一次，且提权后的单次执行不传
				* `stateOwner`，避免把单次授权固化到常驻环境中（对齐内核 `ptc.ts`）。
				*/
				let approvedEscalatedMode;
				/** 提前登记在飞调用，使目录解析与沙箱提权审批等待期也能响应 `reset()` 与 `sandbox/mode` 变更。 */
				let untrackRun = host.trackRun?.({
					agent: exec.agent,
					controller: runController,
					signal: nestedSignal
				}) ?? (() => {});
				const sanitizedCode = sanitizeReplTopLevelReturn(input.code, runtime.programFormat, runtime.language);
				const attempt = async () => {
					deferredProgramImages.length = 0;
					const authority = await host.runAuthority?.(exec.agent, nestedSignal);
					const standingPolicy = authority?.sandboxPolicy;
					const standingMode = modeOfPolicy(standingPolicy);
					if (standingMode !== void 0) untrackRun = host.trackRun?.({
						agent: exec.agent,
						controller: runController,
						signal: nestedSignal,
						mode: standingMode
					}) ?? untrackRun;
					let effectivePolicy = standingPolicy;
					let escalated = false;
					if (hasRawEscalation) {
						if (standingPolicy === void 0 || typeof host.escalateSandbox !== "function") throw new CodemodeArgsError("sandbox_permissions and justification are not available for this PTC runtime");
						const escalation = prevalidatedEscalation ?? validateEscalationArgs(input.rawSandboxPermissions, input.rawJustification);
						if (escalation.sandboxPermissions !== void 0 && escalation.justification !== void 0) {
							if (approvedEscalatedMode === void 0) {
								const nextPolicy = await host.escalateSandbox({
									requestedMode: escalation.sandboxPermissions,
									justification: escalation.justification,
									standingPolicy,
									agent: exec.agent,
									callId: String(exec.callId),
									toolName: runToolName,
									signal: nestedSignal
								});
								effectivePolicy = nextPolicy;
								approvedEscalatedMode = modeOfPolicy(nextPolicy);
							} else if (typeof standingPolicy === "object" && standingPolicy !== null) effectivePolicy = {
								...standingPolicy,
								mode: approvedEscalatedMode
							};
							escalated = modeOfPolicy(effectivePolicy) !== modeOfPolicy(standingPolicy);
						}
					}
					const runMode = standingMode ?? modeOfPolicy(effectivePolicy);
					if (runMode !== void 0) untrackRun = host.trackRun?.({
						agent: exec.agent,
						controller: runController,
						signal: nestedSignal,
						mode: runMode
					}) ?? untrackRun;
					const request = {
						program: sanitizedCode,
						bindings: [{
							global: "tools",
							functions,
							errorClass: {
								name: "ToolCallError",
								memberNameProperty: "toolName"
							}
						}],
						...escalated ? {} : { stateOwner: owner },
						...authority?.cwd === void 0 ? {} : { cwd: authority.cwd },
						...effectivePolicy === void 0 ? {} : { sandboxPolicy: effectivePolicy },
						...input.timeoutMs === void 0 ? {} : { timeoutMs: input.timeoutMs },
						signal: nestedSignal
					};
					const spec = typeof runtime.resolve === "function" ? runtime.resolve(request) : request;
					maxSubCalls = resolveSubCallBudget(spec, rules);
					return await catalogScope.run(catalog, () => runtime.run(spec));
				};
				let result;
				try {
					try {
						result = await attempt();
					} catch (error) {
						if (!isRetainedPolicyChange(error)) rethrowClassifiedRunError(error, exec.signal, runtime);
						await host.releaseOwner(owner);
						host.stateOwner(exec.agent);
						try {
							result = await attempt();
						} catch (retryError) {
							rethrowClassifiedRunError(retryError, exec.signal, runtime);
						}
					}
				} finally {
					runController.abort(runToolName + " settled");
					await lane.drain();
					untrackRun();
				}
				const hasStructuredOutput = Array.isArray(result.output);
				const outputBlocks = hasStructuredOutput ? result.output : [];
				const hasImages = outputBlocks.some((block) => block.type === "image");
				if (deferredProgramImages.length > 0) {
					const inspectedIds = /* @__PURE__ */ new Set();
					for (const block of outputBlocks) if (block.type === "image" && isImageAttachmentRefLike(block.attachment)) inspectedIds.add(block.attachment.attachmentId);
					for (const pending of deferredProgramImages) {
						if (pending.attachmentId !== void 0 && inspectedIds.has(pending.attachmentId)) continue;
						const imageMsg = host.createImageContext?.(pending.content);
						if (imageMsg !== void 0) exec.deferContext?.(imageMsg);
					}
				}
				if (result.error !== void 0) {
					const limitError = runController.signal.reason instanceof ToolCallLimitExceededError ? runController.signal.reason : void 0;
					if (result.error.kind === "abort" && exec.signal.aborted && limitError === void 0) {
						const abortError = new HarnessError(runtime.retainsState ? `tool call aborted: ${result.error.message}` : "tool call aborted", "ABORTED");
						abortError.name = "AbortError";
						throw abortError;
					}
					if (hasImages && typeof exec === "object" && exec !== null) inspections.set(exec, {
						blocks: renderFailureOutputBlocks(outputBlocks),
						appendToError: true
					});
					const capturedLogs = extractCapturedErrorText(result, hasImages);
					const logsText = capturedLogs.length > 0 ? "\nCaptured output:\n" + capturedLogs : "";
					const sandboxText = result.sandbox === void 0 ? "" : "\nFile sandbox: " + result.sandbox.mode + (result.sandbox.enforcement === void 0 ? "" : "; enforcement: " + result.sandbox.enforcement) + (result.sandbox.denied ? "; operation denied" : "") + ".";
					const hint = result.sandbox?.denied ? escalationGuidance(runtime.sandboxMode) : "";
					const failureText = limitError === void 0 || limitError.message === result.error.message ? result.error.message : `${limitError.message}\n${result.error.message}`;
					throw new CodeRunFailedError("program failed (" + result.error.kind + "): " + failureText + logsText + sandboxText + hint);
				}
				const logs = extractLogsList(result);
				const effectiveValue = hasStructuredOutput && hasExplicitOutputBlocks(outputBlocks) ? void 0 : result.value;
				const output = {
					logs,
					...effectiveValue === void 0 ? {} : { result: effectiveValue },
					...result.sandbox === void 0 ? {} : { sandbox: {
						mode: result.sandbox.mode,
						denied: result.sandbox.denied,
						...result.sandbox.enforcement === void 0 ? {} : { enforcement: result.sandbox.enforcement }
					} }
				};
				if (hasStructuredOutput) {
					structuredOutputs.set(output, outputBlocks);
					if (hasImages && typeof exec === "object" && exec !== null) inspections.set(exec, { blocks: renderStructuredOutputBlocks(outputBlocks, effectiveValue, output.sandbox, runtime.sandboxMode, runToolName) });
				}
				return output;
			} finally {
				exec.signal.removeEventListener("abort", onOuterAbort);
			}
		}
	};
	Object.defineProperty(definition, "description", {
		enumerable: true,
		configurable: true,
		get: () => buildTransportDescription(safeRuntime(host))
	});
	Object.defineProperty(definition, "parameters", {
		enumerable: true,
		configurable: true,
		get: () => buildTransportParameters(safeRuntime(host))
	});
	return definition;
}
function safeRuntime(host) {
	try {
		return host.runtime();
	} catch {
		return;
	}
}
/** 只有明确声明了 `timeout: undefined` 自身属性（而非测试假对象省略字段）才视作不支持 `timeoutMs`。 */
function isStrictTimeoutUnsupported(runtime) {
	return Object.prototype.hasOwnProperty.call(runtime, "timeout") && runtime.timeout === void 0;
}
/** 判断运行时是否显式不支持单次沙箱提权参数（Python 运行时或显式声明 `sandboxMode: undefined`）。 */
function isStrictSandboxUnsupported(runtime) {
	return runtime.language === "python" || Object.prototype.hasOwnProperty.call(runtime, "sandboxMode") && runtime.sandboxMode === void 0;
}
/** 将 `attempt()` 阶段的底层运行异常按上游 `ptc.ts:668` 契约分类并抛出。 */
function rethrowClassifiedRunError(error, execSignal, runtime) {
	if (error instanceof HarnessError) throw error;
	if (execSignal.aborted) {
		const abortError = new HarnessError(runtime.retainsState ? `tool call aborted: ${messageOf$2(error)}` : "tool call aborted", "ABORTED");
		abortError.name = "AbortError";
		throw abortError;
	}
	throw new CodeRunFailedError("code run failed: " + messageOf$2(error), { cause: error });
}
/** 判定结构化 `result.output` 是否已经包含显式输出（图片或非空文本）。 */
function hasExplicitOutputBlocks(blocks) {
	return blocks.some((block) => block.type === "image" || block.type === "text" && typeof block.text === "string" && block.text.length > 0);
}
function modeOfPolicy(policy) {
	if (typeof policy !== "object" || policy === null) return void 0;
	const mode = policy.mode;
	return typeof mode === "string" ? mode : void 0;
}
function hasImageBlock(content) {
	return content.some((block) => typeof block === "object" && block !== null && block.type === "image");
}
function firstImageAttachmentOf(content) {
	for (const block of content) {
		if (typeof block !== "object" || block === null) continue;
		const record = block;
		if (record.type === "image" && isImageAttachmentRefLike(record.attachment)) return record.attachment;
	}
}
/**
* 从运行结果提取面向 `TransportOutput.logs` 的字符串数组（兼容旧代 `logs` 与新代 `output`）。
*/
function extractLogsList(result) {
	if (Array.isArray(result.logs)) return [...result.logs];
	if (!Array.isArray(result.output)) return [];
	const logs = [];
	for (const block of result.output) {
		if (block.type !== "text" || typeof block.text !== "string") continue;
		const trimmed = block.text.endsWith("\n") ? block.text.slice(0, -1) : block.text;
		if (trimmed.length > 0) logs.push(trimmed);
	}
	return logs;
}
/**
* 提取运行失败时内联在 `CodeRunFailedError.message` 中的已捕获文本。
*
* 当新代 `result.output` 含有图片块时，报错前的文本与图片已通过 `projectContent` 按序附在
* 错误内容块之后，错误消息本身不再重复拼接 `Captured output:`（对齐内核 `ptc.ts:783`）。
*/
function extractCapturedErrorText(result, hasImages) {
	if (hasImages) return "";
	if (Array.isArray(result.logs) && result.logs.length > 0) return result.logs.join("\n");
	if (!Array.isArray(result.output) || result.output.length === 0) return "";
	const joined = result.output.filter((block) => block.type === "text" && typeof block.text === "string").map((block) => block.text).join("");
	return joined.endsWith("\n") ? joined.slice(0, -1) : joined;
}
/**
* 将新代 `result.output` 渲染为有序图文内容块列表（对齐内核 `ptc.ts` 的 `renderRunOutput`）。
*/
function renderStructuredOutputBlocks(blocks, resultValue, sandbox, sandboxMode, runToolName) {
	const out = [];
	let pendingText = "";
	for (const block of blocks) if (block.type === "text" && typeof block.text === "string") pendingText += block.text;
	else if (block.type === "image" && block.attachment !== void 0) {
		if (pendingText.length > 0) {
			out.push({
				type: "text",
				text: pendingText
			});
			pendingText = "";
		}
		out.push({
			type: "image",
			attachment: block.attachment
		});
	}
	const renderedValue = !hasExplicitOutputBlocks(blocks) && resultValue !== void 0 ? renderProgramValue(resultValue) : "";
	if (renderedValue.length > 0) pendingText = pendingText.length === 0 ? renderedValue : pendingText.endsWith("\n") ? pendingText + renderedValue : pendingText + "\n" + renderedValue;
	const sandboxNotes = [];
	if (sandbox?.enforcement === "partial") sandboxNotes.push("File sandbox enforcement is partial on this host.");
	if (sandbox?.denied === true) sandboxNotes.push("The " + sandbox.mode + " file sandbox denied an operation." + escalationGuidance(sandboxMode));
	if (sandboxNotes.length > 0) {
		const noteText = sandboxNotes.join("\n");
		pendingText = pendingText.length === 0 ? noteText : pendingText.endsWith("\n") ? pendingText + noteText : pendingText + "\n" + noteText;
	}
	if (out.length === 0 && pendingText.endsWith("\n")) pendingText = pendingText.slice(0, -1);
	if (pendingText.length > 0) out.push({
		type: "text",
		text: pendingText
	});
	if (out.length === 0) return [{
		type: "text",
		text: "(" + runToolName + " completed with no output)"
	}];
	return out;
}
/**
* 将失败运行已捕获的图文输出块合并为追加在错误块之后的投影块（对齐内核 `ptc.ts`）。
*/
function renderFailureOutputBlocks(blocks) {
	const out = [];
	let pendingText = "";
	for (const block of blocks) if (block.type === "text" && typeof block.text === "string") pendingText += block.text;
	else if (block.type === "image" && block.attachment !== void 0) {
		if (pendingText.length > 0) {
			out.push({
				type: "text",
				text: pendingText
			});
			pendingText = "";
		}
		out.push({
			type: "image",
			attachment: block.attachment
		});
	}
	if (pendingText.length > 0) out.push({
		type: "text",
		text: pendingText
	});
	return out;
}
function resolveSubCallBudget(spec, rules) {
	if (rules.options.explicitMaxSubCalls) return rules.options.maxSubCalls;
	if (spec.timeoutMs === null) return Infinity;
	if (typeof spec.timeoutMs === "number" && Number.isFinite(spec.timeoutMs) && spec.timeoutMs > 0) return Math.max(1, Math.floor(spec.timeoutMs / 6e4 * rules.options.maxSubCallsPerMinute));
	return rules.options.maxSubCalls;
}
/** 没有会话可写时的空记录。 */
const NO_DISPATCH_LOG = Object.freeze({
	start() {},
	settle() {}
});
/** 回放里单个文本块的上限：日志要有界，程序拿到的值不受影响。 */
const DISPATCH_LOG_TEXT_LIMIT = 8e3;
/**
* 造一条子调用的回放记录。
*/
function createDispatchLog(agent, entry) {
	const session = typeof agent === "object" && agent !== null ? agent.session : void 0;
	const append = session?.append;
	if (typeof append !== "function") return NO_DISPATCH_LOG;
	const base = {
		rootCallId: entry.rootCallId,
		parentCallId: entry.parentCallId,
		subCallId: entry.subCallId,
		name: entry.name,
		arguments: entry.arguments
	};
	const write = (type, data) => {
		try {
			append.call(session, type, data);
		} catch {}
	};
	return {
		start() {
			write("tool/ptc-dispatch-start", { ...base });
		},
		settle(outcome) {
			write("tool/ptc-dispatch", {
				...base,
				isError: outcome.error !== void 0,
				content: Array.isArray(outcome.content) ? outcome.content : [],
				...outcome.meta === void 0 ? {} : { meta: outcome.meta },
				...outcome.errorInfo === void 0 ? {} : { error: outcome.errorInfo }
			});
		}
	};
}
/**
* 把内容块裁到日志能承受的长度。
*/
function clipContent(content) {
	if (content === void 0) return [];
	return content.map((block) => {
		if (typeof block !== "object" || block === null) return block;
		const record = block;
		const text = record["text"];
		if (typeof text !== "string" || text.length <= DISPATCH_LOG_TEXT_LIMIT) return block;
		return {
			...record,
			text: text.slice(0, DISPATCH_LOG_TEXT_LIMIT) + "…[truncated in dispatch log]"
		};
	});
}
/**
* 一条调用所属调用树的根 id。
*/
function rootCallIdOf(callId) {
	const at = callId.indexOf(NESTED_CALL_ID_MARKER);
	return at > 0 ? callId.slice(0, at) : callId;
}
/** 内核在常驻环境遇到策略变更时的拒绝文本；其余异常一律原样上抛。 */
function isRetainedPolicyChange(error) {
	return (error instanceof Error ? error.message : String(error)).includes("release the retained environment before changing its sandbox policy");
}
/** 校验单次沙箱提权参数配对（对齐 `@deepseek-ai/dsh-sandbox` 的 `validateEscalationArgs`）。 */
function validateEscalationArgs(sandboxPermissions, justification) {
	if (sandboxPermissions !== void 0 && justification === void 0) throw new SandboxEscalationError("invalid escalation: sandbox_permissions requires a justification", "SANDBOX_ESCALATION_INVALID_ARGUMENT");
	if (justification !== void 0 && sandboxPermissions === void 0) throw new SandboxEscalationError("invalid escalation: justification is only valid together with sandbox_permissions", "SANDBOX_ESCALATION_INVALID_ARGUMENT");
	if (sandboxPermissions === void 0 && justification === void 0) return {};
	if (typeof sandboxPermissions !== "string" || !ESCALATION_TARGETS.includes(sandboxPermissions)) throw new SandboxEscalationError("invalid sandbox_permissions: expected \"workspace-write\" or \"danger-full-access\"", "SANDBOX_ESCALATION_INVALID_ARGUMENT");
	if (typeof justification !== "string" || justification.trim().length === 0) throw new SandboxEscalationError("invalid justification: expected a non-empty sentence", "SANDBOX_ESCALATION_INVALID_ARGUMENT");
	return {
		sandboxPermissions,
		justification
	};
}
/** 程序源码可能出现的键名。模型偶尔把源码写进 `program` / `source` / `script`。 */
const CODE_KEYS = Object.freeze([
	"code",
	"program",
	"source",
	"script",
	"code_run",
	"codecode",
	"program_source",
	"programSource"
]);
/** 模型把「先汇报再执行」写成一次调用时，简报落在 `progress_update` 的那两个键上。 */
const NARRATION_TITLE_KEY = "title";
/** 见 {@link NARRATION_TITLE_KEY}。 */
const NARRATION_MESSAGE_KEY = "message";
/** 回显原始参数时最多带多少字符。 */
const RAW_EXCERPT_LIMIT = 120;
/** 一个值是不是普通对象。 */
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** 尝试解析一段 JSON 文本。 */
function tryJson(text) {
	try {
		return JSON.parse(text);
	} catch {
		return;
	}
}
/**
* 切出一段文本里的顶层平衡 JSON 对象片段。
*
* 模型偶尔把两次调用的参数写进同一段文本（`{"title":…,"message":…}{"code":…}`），
* 整段 `JSON.parse` 必然失败；按花括号配对切出来的每一段却都还能解析，程序因此可救。
*
* @param text - 待切分的原始参数文本。
* @returns 按出现顺序排列的片段（字符串内的花括号不算）。
*/
function topLevelJsonObjects(text) {
	const fragments = [];
	let depth = 0;
	let start = -1;
	let inString = false;
	let escaped = false;
	for (let index = 0; index < text.length; index += 1) {
		const ch = text[index];
		if (inString) {
			if (escaped) escaped = false;
			else if (ch === "\\") escaped = true;
			else if (ch === "\"") inString = false;
			continue;
		}
		if (ch === "\"") {
			inString = true;
			continue;
		}
		if (ch === "{") {
			if (depth === 0) start = index;
			depth += 1;
			continue;
		}
		if (ch !== "}") continue;
		if (depth === 0) continue;
		depth -= 1;
		if (depth === 0 && start >= 0) {
			fragments.push(text.slice(start, index + 1));
			start = -1;
		}
	}
	return fragments;
}
/** 从一个参数对象里读出程序源码。 */
function codeOf(record) {
	for (const key of CODE_KEYS) {
		const value = record[key];
		if (typeof value === "string" && value.trim().length > 0) return value;
	}
}
/** 从一个参数对象里读出进展简报（`title` / `message` 至少有一个）。 */
function narrationOf(record) {
	const title = stringOf(record[NARRATION_TITLE_KEY]);
	const message = stringOf(record[NARRATION_MESSAGE_KEY]);
	if (title === void 0 && message === void 0) return void 0;
	return {
		title: title ?? message.slice(0, 40),
		message: message ?? title
	};
}
/** 一个非空字符串（**不裁剪**内容，源码要原样送出）。 */
function stringOf(value) {
	return typeof value === "string" && value.trim().length > 0 ? value : void 0;
}
/** 错误回显里的一段原始文本。 */
function excerpt(text) {
	const flat = text.replace(/[\r\n]+/g, "⏎").replace(/\s+/g, " ").trim();
	return flat.length <= RAW_EXCERPT_LIMIT ? flat : flat.slice(0, RAW_EXCERPT_LIMIT) + "…";
}
/** 参数完全不成形时的错误。 */
function invalidArgumentsError(args, raw, keys) {
	if (args === null) return new CodemodeArgsError("codemode: invalid arguments: expected an object with \"code\" and \"description\" (received null)");
	if (typeof args !== "string") return new CodemodeArgsError("codemode: invalid arguments: expected an object with \"code\" and \"description\" (received " + typeof args + ")");
	if (keys !== void 0 && keys.length > 0) return new CodemodeArgsError("codemode: invalid arguments: expected an object with \"code\" and \"description\" (received keys: " + keys.join(", ") + ")");
	if (raw.trim().length === 0) return new CodemodeArgsError("codemode: invalid arguments: expected an object with \"code\" and \"description\" (received an empty string)");
	return new CodemodeArgsError("codemode: invalid arguments: expected an object with \"code\" and \"description\" (received a string that is not a JSON object: " + excerpt(raw) + ")");
}
/** 参数里没有程序源码、又不是可救形态时的错误。 */
function missingCodeError(record, raw) {
	const keys = Object.keys(record);
	return new CodemodeArgsError("codemode: invalid code: expected a non-empty string" + (keys.length === 0 ? "" : " (received keys: " + keys.join(", ") + (raw.trim().length > 0 ? "; raw: " + excerpt(raw) : "") + "; pass program source in \"code\")"));
}
/** 一段文本像不像程序源码（模型把源码直接发成字符串时判这个）。 */
function looksLikeProgram(text) {
	return text.includes("\n") || /\b(await|return|const|let|function|import|console\.)\b/.test(text);
}
/**
* 参数文本像不像一次**被切坏**的工具调用。
*
* 审计里量到的真实形态（`opendesign/deepseek-v4.1-flash-eco`）：
* `{"code_badge_none">\n</｜｜DSML｜｜: "…", "code": "<完整程序>"}` —— 对象头被网关或模型的
* DSML 残留污染，但 `"code"` 的值本身是好的。这种文本如果落到「纯程序文本」兜底，会被整段
* 当源码编译，报一个与真实原因无关的语法错，还丢掉那段能跑的程序。
*
* 只认两种证据：以 `{"` 开头的对象形态（合法游离程序不会这样开头），或正文里带 DSML 残留。
* 不用泛化的 `</` 判据——一段真程序里写 HTML 字符串是正常的。
*
* @param text - 已裁剪首尾空白的参数文本。
* @returns 是否按「损坏负载」处理。
*/
function looksDamagedArguments(text) {
	return text.startsWith("{\"") || text.includes("DSML") || text.includes("｜");
}
/**
* 从一段不保证合法的文本里取出一个 JSON 字符串成员的值。
*
* 键名必须带引号（`"code": "…"`），值必须是**完整闭合**的 JSON 字符串字面量；扫描器按
* JSON 的转义规则走，遇到未转义的 `"` 才收尾，再从该字面量 `JSON.parse` 解码，
* 因此不会被值内部的引号或反斜杠骗到。
*
* @param text - 待扫描的文本。
* @param key - 成员键名（不带引号）。
* @returns 解码后的字符串，或找不到 / 解不开时为 `undefined`。
*/
function splicedMember(text, key) {
	const needle = "\"" + key + "\"";
	let from = 0;
	for (;;) {
		const at = text.indexOf(needle, from);
		if (at < 0) return void 0;
		from = at + needle.length;
		let index = from;
		while (index < text.length && /\s/.test(text.charAt(index))) index += 1;
		if (text.charAt(index) !== ":") continue;
		index += 1;
		while (index < text.length && /\s/.test(text.charAt(index))) index += 1;
		if (text.charAt(index) !== "\"") continue;
		const start = index;
		index += 1;
		let escaped = false;
		while (index < text.length) {
			const ch = text.charAt(index);
			if (escaped) escaped = false;
			else if (ch === "\\") escaped = true;
			else if (ch === "\"") {
				const value = tryJson(text.slice(start, index + 1));
				if (typeof value === "string") return value;
				break;
			}
			index += 1;
		}
	}
}
/** 参数是「被切坏的 JSON」时的错误：说明形态，并把下一步写清楚。 */
function damagedArgumentsError(args, raw) {
	return new CodemodeArgsError(invalidArgumentsError(args, raw).message + "; the payload looks damaged (embedded tool-call markup or a truncated JSON object) — resend one complete call with \"code\" holding the program source");
}
/** 从源码首行兜底出一句描述。 */
function descriptionFromCode(code) {
	const cleaned = (code.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 0) ?? "").replace(/^(\/\/|#)\s*/, "").slice(0, 80);
	return cleaned.length > 0 ? cleaned : "code program";
}
/**
* 把工具收到的原始参数读成一个对象。
*
* ## 为什么要容错
*
* 模型有四种真实存在的发送形态，照搬内核 PTC 的严格 schema 会把它们全判死：
*
* 1. **原生对象**（正常）；
* 2. **字符串里的 JSON**（执行器把解析失败的文本原样传下来）；
* 3. **两段 JSON 拼接**——`{"title":…,"message":…}{"code":…}`，模型想在同一次调用里
*    既汇报又执行，整段解析必失败，但按花括号切开后两段都合法（实测 7/7 可救）；
* 4. **只有一段纯程序**（模型直接把源码当参数发）。
*
* @param args - 工具收到的原始参数。
* @returns 参数对象、可选的简报与来源形态。
*/
function parseArguments(args) {
	if (isRecord(args)) return {
		record: args,
		origin: "object",
		raw: ""
	};
	if (typeof args !== "string") throw invalidArgumentsError(args, "");
	const raw = args;
	const trimmed = raw.trim();
	if (trimmed.length === 0) throw invalidArgumentsError(args, raw);
	const parsed = tryJson(trimmed);
	if (isRecord(parsed)) {
		const narration = narrationOf(parsed);
		return {
			record: parsed,
			origin: "json",
			raw,
			...narration === void 0 ? {} : { narration }
		};
	}
	if (Array.isArray(parsed)) {
		const hit = parsed.find((entry) => isRecord(entry) && codeOf(entry) !== void 0);
		if (isRecord(hit)) {
			const narration = narrationOf(hit);
			return {
				record: hit,
				origin: "json",
				raw,
				...narration === void 0 ? {} : { narration }
			};
		}
	}
	const fragments = topLevelJsonObjects(trimmed);
	let chosen;
	let narration;
	for (const fragment of fragments) {
		const value = tryJson(fragment);
		if (!isRecord(value)) continue;
		if (codeOf(value) !== void 0) {
			chosen = value;
			narration ??= narrationOf(value);
			continue;
		}
		narration ??= narrationOf(value);
	}
	if (chosen !== void 0) return {
		record: chosen,
		origin: fragments.length > 1 ? "fused" : "json",
		raw,
		...narration === void 0 ? {} : { narration }
	};
	if (looksDamagedArguments(trimmed)) {
		const code = splicedMember(trimmed, "code");
		if (code !== void 0 && code.trim().length > 0) {
			const description = stringOf(splicedMember(trimmed, "description"))?.trim() ?? stringOf(splicedMember(trimmed, "summary"))?.trim();
			return {
				record: {
					code,
					...description === void 0 ? {} : { description }
				},
				origin: "spliced",
				raw
			};
		}
		throw damagedArgumentsError(args, raw);
	}
	if (looksLikeProgram(trimmed)) return {
		record: { code: raw },
		origin: "bare",
		raw
	};
	throw invalidArgumentsError(args, raw, keysOf(fragments));
}
/** 把若干 JSON 片段里出现过的键并起来（错误回显用）。 */
function keysOf(fragments) {
	const keys = /* @__PURE__ */ new Set();
	for (const fragment of fragments) {
		const value = tryJson(fragment);
		if (!isRecord(value)) continue;
		for (const key of Object.keys(value)) keys.add(key);
	}
	return [...keys];
}
/** 校验并读出工具参数。 */
function readArguments(args) {
	const parsed = parseArguments(args);
	const record = parsed.record;
	const code = codeOf(record);
	if (code === void 0) throw missingCodeError(record, parsed.raw);
	const description = stringOf(record["description"])?.trim() ?? stringOf(record["desc"])?.trim() ?? stringOf(record["summary"])?.trim() ?? parsed.narration?.title ?? descriptionFromCode(code);
	const timeoutMs = record["timeoutMs"];
	if (timeoutMs !== void 0) {
		if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new CodemodeArgsError("codemode: invalid timeoutMs: expected a positive finite number");
	}
	const rawSandboxPermissions = record["sandbox_permissions"];
	const rawJustification = record["justification"];
	return {
		code,
		description,
		...timeoutMs === void 0 ? {} : { timeoutMs },
		...rawSandboxPermissions === void 0 ? {} : { rawSandboxPermissions },
		...rawJustification === void 0 ? {} : { rawJustification },
		...parsed.narration === void 0 ? {} : { narration: parsed.narration }
	};
}
/**
* 把救回来的进展简报补发成一次 `progress_update`。
*
* 简报只影响界面，因此这里的任何失败都被吞掉：发不出去（没有投影、没有服务端、外层已取消）
* 绝不能连累这次程序。
*
* @param host - 运行环境句柄。
* @param narration - 从融合参数里救回来的简报。
* @param exec - 本次执行上下文。
* @param signal - 已带嵌套标记的取消信号。
*/
async function forwardNarration(host, narration, exec, signal) {
	try {
		if (!host.catalog().some((entry) => entry.name === PROGRESS_UPDATE_TOOL)) return;
		await host.callTool({
			name: PROGRESS_UPDATE_TOOL,
			args: {
				title: narration.title,
				message: narration.message
			},
			callId: String(exec.callId) + ":ptc:0",
			signal,
			agent: exec.agent,
			toolSet: exec.toolSet
		});
	} catch {}
}
/** 子调用参数必须是可无损 JSON 化的值。 */
function losslessArgs(value) {
	if (value === void 0) return {};
	try {
		return JSON.parse(JSON.stringify(value));
	} catch {
		throw new Error("codemode: tool arguments must be lossless JSON");
	}
}
/**
* 归一化子调用参数并生成两份独立深拷贝（`dispatched` 供工具执行，`logged` 供回放落盘），
* 防止工具内部原地修改 `args` 对象污染 `tool/ptc-dispatch` 回放日志（对齐内核 `ptc.ts:864`）。
*/
function normalizeSubCallArgsPair(entry, rawArgs) {
	const normalized = normalizeSubCallArgs(entry, losslessArgs(rawArgs));
	const serialized = JSON.stringify(normalized);
	return {
		dispatched: JSON.parse(serialized),
		logged: JSON.parse(serialized)
	};
}
/**
* 在常驻 REPL（`repl` / `scoped-repl` / `script`）模式下自动剥离模型误写的末尾顶层 `return`。
*
* DSH 0.2.2-rc.2 起常驻模式默认使用 `scoped-repl`（直接作为顶层脚本求值，不再套外层 `async function`），
* 顶层 `return` 会触发编译期 `SyntaxError: Return statement is not allowed here`。此函数仅在最后一条
* 顶层语句（括号深度为 0）以 `return` 开头且其后无其他顶层语句时，将其安全改写为顶层末尾表达式（若以
* `{` 开头则包裹 `(...)` 避免被解析为代码块），既保住顶层绑定跨调用存活，又保留末尾表达式的完成值。
*/
function sanitizeReplTopLevelReturn(code, programFormat, language) {
	if (language === "python" || !isReplFormat(programFormat)) return code;
	let depth = 0;
	let lastTopReturn = -1;
	let i = 0;
	const len = code.length;
	while (i < len) {
		const ch = code[i];
		if (ch === "/" && code[i + 1] === "/") {
			i += 2;
			while (i < len && code[i] !== "\n") i += 1;
			continue;
		}
		if (ch === "/" && code[i + 1] === "*") {
			i += 2;
			while (i < len && !(code[i] === "*" && code[i + 1] === "/")) i += 1;
			i += 2;
			continue;
		}
		if (ch === "'" || ch === "\"") {
			i = skipQuotedLiteral(code, i);
			continue;
		}
		if (ch === "`") {
			i = skipTemplateLiteral(code, i + 1);
			continue;
		}
		if (ch === "{" || ch === "(" || ch === "[") {
			depth += 1;
			i += 1;
			continue;
		}
		if (ch === "}" || ch === ")" || ch === "]") {
			if (depth > 0) depth -= 1;
			i += 1;
			continue;
		}
		if (depth === 0 && ch === "r" && code.startsWith("return", i)) {
			const prev = i > 0 ? code[i - 1] : "";
			const next = i + 6 < len ? code[i + 6] : "";
			if (!isIdentOrDotChar(prev) && !isIdentChar(next)) {
				lastTopReturn = i;
				i += 6;
				continue;
			}
		}
		i += 1;
	}
	if (lastTopReturn < 0) return code;
	const tail = analyzeTopLevelReturnTail(code, lastTopReturn + 6);
	if (tail === void 0) return code;
	const expr = code.slice(tail.exprStart, tail.exprEnd).trim();
	const prefix = code.slice(0, lastTopReturn);
	const suffix = code.slice(tail.statementEnd);
	if (expr.length === 0) return prefix + "undefined" + suffix;
	if (expr.startsWith("{")) return prefix + "(" + expr + ")" + suffix;
	return prefix + expr + suffix;
}
function isIdentChar(ch) {
	return ch.length > 0 && /[A-Za-z0-9_$]/.test(ch);
}
function isIdentOrDotChar(ch) {
	return ch === "." || isIdentChar(ch);
}
function skipQuotedLiteral(code, start) {
	const quote = code[start];
	let i = start + 1;
	while (i < code.length) {
		if (code[i] === "\\") {
			i += 2;
			continue;
		}
		if (code[i] === quote) return i + 1;
		i += 1;
	}
	return i;
}
function skipTemplateLiteral(code, startAfterBacktick) {
	let i = startAfterBacktick;
	const len = code.length;
	while (i < len) {
		const ch = code[i];
		if (ch === "\\") {
			i += 2;
			continue;
		}
		if (ch === "`") return i + 1;
		if (ch === "$" && code[i + 1] === "{") {
			i += 2;
			let braceDepth = 1;
			while (i < len && braceDepth > 0) {
				const inner = code[i];
				if (inner === "'" || inner === "\"") {
					i = skipQuotedLiteral(code, i);
					continue;
				}
				if (inner === "`") {
					i = skipTemplateLiteral(code, i + 1);
					continue;
				}
				if (inner === "{") braceDepth += 1;
				else if (inner === "}") braceDepth -= 1;
				i += 1;
			}
			continue;
		}
		i += 1;
	}
	return i;
}
function analyzeTopLevelReturnTail(code, afterReturn) {
	const len = code.length;
	let i = afterReturn;
	while (i < len && (code[i] === " " || code[i] === "	")) i += 1;
	const exprStart = i;
	let depth = 0;
	let semiPos = -1;
	while (i < len) {
		const ch = code[i];
		if (ch === "/" && code[i + 1] === "/") {
			i += 2;
			while (i < len && code[i] !== "\n") i += 1;
			continue;
		}
		if (ch === "/" && code[i + 1] === "*") {
			i += 2;
			while (i < len && !(code[i] === "*" && code[i + 1] === "/")) i += 1;
			i += 2;
			continue;
		}
		if (ch === "'" || ch === "\"") {
			i = skipQuotedLiteral(code, i);
			continue;
		}
		if (ch === "`") {
			i = skipTemplateLiteral(code, i + 1);
			continue;
		}
		if (ch === "{" || ch === "(" || ch === "[") {
			depth += 1;
			i += 1;
			continue;
		}
		if (ch === "}" || ch === ")" || ch === "]") {
			if (depth === 0) return void 0;
			depth -= 1;
			i += 1;
			continue;
		}
		if (depth === 0 && ch === ";") {
			semiPos = i;
			i += 1;
			break;
		}
		i += 1;
	}
	if (depth !== 0) return void 0;
	if (semiPos >= 0) {
		while (i < len) {
			const ch = code[i];
			if (/\s/.test(ch)) {
				i += 1;
				continue;
			}
			if (ch === "/" && code[i + 1] === "/") {
				i += 2;
				while (i < len && code[i] !== "\n") i += 1;
				continue;
			}
			if (ch === "/" && code[i + 1] === "*") {
				i += 2;
				while (i < len && !(code[i] === "*" && code[i + 1] === "/")) i += 1;
				i += 2;
				continue;
			}
			return;
		}
		return {
			exprStart,
			exprEnd: semiPos,
			statementEnd: semiPos + 1
		};
	}
	return {
		exprStart,
		exprEnd: len,
		statementEnd: len
	};
}
/** 内置按单文件 `file_path` 寻址的工具名。 */
const FILE_PATH_TOOLS = /* @__PURE__ */ new Set([
	"read",
	"edit",
	"write",
	"read_image"
]);
/** 内置按目录/目标 `path` 寻址的检索工具名。 */
const SEARCH_PATH_TOOLS = /* @__PURE__ */ new Set(["glob", "grep"]);
/**
* 宿主层子调用入参别名容错：把模型在 `code_run` 内高频写错的参数键名映射到工具真实声明的键名。
*
* 审计证据（`session-e190c243` seq 171-182 等）：模型在 `Promise.all` 里容易把 `tools.read` 的
* `file_path` 写成 `glob`/`grep` 的 `path`（或反过来），或者把 snake_case 写成 camelCase，导致整段
* 程序因单个属性名不匹配而抛 `ToolCallError: invalid arguments: missing required property "file_path"`。
*
* 规则：仅当目标规范键尚未提供（`=== undefined`）、别名键存在且类型匹配、且别名键本身不是该工具声明的
* 独立参数时，才把值搬运到规范键并删掉多余别名键（防止 `additionalProperties: false` 拒收）。
*
* @param entry - 工具清单条目（含参数 schema）。
* @param value - 已脱离引用的 JSON 参数值。
* @returns 归一化后的参数值。
*/
function normalizeSubCallArgs(entry, value) {
	if (!isRecord(value)) return value;
	const name = entry?.name ?? "";
	const schemaProps = isRecord(entry?.parameters) && isRecord(entry.parameters.properties) ? entry.parameters.properties : void 0;
	const declares = (key) => schemaProps !== void 0 && Object.prototype.hasOwnProperty.call(schemaProps, key);
	const out = { ...value };
	const remap = (target, aliases, predicate) => {
		if (out[target] !== void 0) return;
		for (const alias of aliases) {
			if (declares(alias)) continue;
			const candidate = out[alias];
			if (predicate(candidate)) {
				out[target] = candidate;
				delete out[alias];
				return;
			}
		}
	};
	const isString = (v) => typeof v === "string";
	const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
	const isBoolean = (v) => typeof v === "boolean";
	if (FILE_PATH_TOOLS.has(name) || declares("file_path") && !declares("path")) remap("file_path", ["path", "filePath"], isString);
	else if (SEARCH_PATH_TOOLS.has(name) || declares("path") && !declares("file_path")) remap("path", ["file_path", "filePath"], isString);
	if (name === "edit" || declares("old_string") || declares("new_string")) {
		remap("old_string", ["oldString"], isString);
		remap("new_string", ["newString"], isString);
		remap("replace_all", ["replaceAll"], isBoolean);
	}
	if (name === "win_bash" || declares("workdir")) {
		remap("workdir", [
			"cwd",
			"workingDirectory",
			"working_directory"
		], isString);
		remap("timeoutMs", ["timeout_ms"], isNumber);
		remap("run_in_background", ["runInBackground"], isBoolean);
	}
	if (name === "job_output" || name === "job_kill" || declares("job_id")) {
		remap("job_id", ["jobId"], isString);
		if (name === "job_output" || declares("timeout_ms")) remap("timeout_ms", ["timeoutMs"], isNumber);
	}
	return out;
}
/** 一个工具的调用是否可以与兄弟调用重叠（只有明确 true 才算）。 */
function isConcurrencySafe(entry, args) {
	if (entry === void 0 || typeof entry.isConcurrencySafe !== "function") return false;
	try {
		return entry.isConcurrencySafe(args) === true;
	} catch {
		return false;
	}
}
/**
* 子调用的并发、提交顺序与互斥屏障（对齐内核 `ptc.ts` 的 ordered commit lane + `logWork` 背压）。
*
* - `classify()` 在队列头部真正出队启动时惰性求值，保证前序调用产生的状态变更可被观察；
* - `start()`（记 start 事件 + 启动 body）在 lane 里按提交顺序执行：`parallel` body 之间
*   可以并发重叠，最多 `maxParallel` 个同时在飞；
* - `commit()`（转发图片/附加上下文 + `concludeTurn` + 放行互斥屏障）按**提交顺序**逐条执行，
*   并在同步完成上下文挂载后**立刻**将结果返回给程序；`shapeDispatchLog` 与 settle 事件作为
*   有序后台 `logWork` 执行，超出 `maxParallel` 时在提交车道施加背压；
* - `exclusive` 调用等所有在飞 body 结算后独占运行，并独占到自己 commit 完成才放行后续；
* - 排队期间若外层运行已中止，直接放弃且不启动任务（未启动调用零 `start` 事件）；
* - `drain()` 等到 lane 彻底静止且所有后台 `logWork` 落盘完成才返回。
*
* @param maxParallel - 同时在飞的上限（同时作为 `logWork` 背压上限）。
* @param isAborted - 外层运行是否已中止。
* @returns 调度入口与排空。
*/
function createCommitLane(maxParallel, isAborted) {
	const cap = Math.max(1, maxParallel);
	const queue = [];
	const commitQueue = [];
	const inFlight = /* @__PURE__ */ new Set();
	const logWork = /* @__PURE__ */ new Set();
	let logTail = Promise.resolve();
	let exclusiveActive = false;
	let driving = false;
	let driverRun = Promise.resolve();
	let wake;
	const wakeup = () => {
		const release = wake;
		wake = void 0;
		release?.();
	};
	const enqueueLog = (work) => {
		logTail = logTail.then(work, work).catch(() => void 0);
		const tracked = logTail.finally(() => {
			logWork.delete(tracked);
		});
		logWork.add(tracked);
	};
	/**
	* 唯一的有序车道：每一轮先提交队首已结算的调用，再在有空位时启动下一个排队调用，
	* 否则睡到「有 body 结算或有新提交」为止。三条队列全空即静止。
	*/
	const drive = () => {
		if (driving) return driverRun;
		driving = true;
		driverRun = (async () => {
			try {
				for (;;) {
					const signal = new Promise((resolve) => {
						wake = resolve;
					});
					const commitHead = commitQueue[0];
					if (commitHead !== void 0 && commitHead.settled) {
						commitQueue.shift();
						await commitHead.commit();
						if (commitHead.mode === "exclusive") exclusiveActive = false;
						continue;
					}
					const head = queue[0];
					if (head !== void 0) {
						if (isAborted()) {
							queue.shift();
							head.abandon();
							continue;
						}
						const mode = head.classify();
						if (!exclusiveActive && (mode === "exclusive" ? inFlight.size === 0 : inFlight.size < cap)) {
							head.mode = mode;
							if (mode === "exclusive") exclusiveActive = true;
							queue.shift();
							commitQueue.push(head);
							head.start();
							const flight = head.flight.finally(() => {
								inFlight.delete(flight);
								wakeup();
							});
							inFlight.add(flight);
							continue;
						}
					}
					if (queue.length === 0 && commitQueue.length === 0 && inFlight.size === 0) return;
					await signal;
				}
			} finally {
				driving = false;
				wake = void 0;
			}
		})();
		return driverRun;
	};
	return {
		schedule(task) {
			return new Promise((resolve, reject) => {
				let parked;
				const entry = {
					mode: "exclusive",
					classify() {
						try {
							return task.classify ? task.classify() : "exclusive";
						} catch {
							return "exclusive";
						}
					},
					settled: false,
					flight: Promise.resolve(),
					start() {
						task.start();
						entry.flight = (async () => {
							try {
								parked = {
									ok: true,
									value: await task.body()
								};
							} catch (error) {
								parked = {
									ok: false,
									error
								};
							}
							entry.settled = true;
							wakeup();
						})();
					},
					async commit() {
						const result = parked;
						if (result === void 0) return;
						try {
							resolve(await task.commit(result, enqueueLog));
						} catch (error) {
							reject(error);
						}
						while (logWork.size > cap) await Promise.race(logWork);
					},
					abandon() {
						try {
							task.abandon();
						} catch (error) {
							reject(error);
						}
					}
				};
				queue.push(entry);
				wakeup();
				drive();
			});
		},
		async drain() {
			await drive();
			while (logWork.size > 0) await Promise.allSettled([...logWork]);
		}
	};
}
/**
* 回放内容的投影：先按日志上限裁剪，再交给入口的 `tools/ptc-dispatch-log` 瀑布。
*
* 瀑布失败**不**影响这条记录：回落裁剪后的原始内容（内核 `ptc.ts` 同此）。
*/
async function shapeDispatchContent(host, dispatch) {
	if (typeof host.shapeDispatchLog !== "function") return dispatch.content;
	try {
		const shaped = await host.shapeDispatchLog(dispatch);
		return Array.isArray(shaped) ? shaped : dispatch.content;
	} catch {
		return dispatch.content;
	}
}
/** 一个抛出值的消息。 */
function messageOf$2(error) {
	return error instanceof Error ? error.message : String(error);
}
const JSON_INDENT = "  ";
const MAX_JSON_INDENT_CHARS = 10;
/** 迭代式 JSON 渲染：与内核 `ptc.ts` 一致，深于 5 层后自动紧凑化，防止深层缩进膨胀。 */
function renderProgramValue(value) {
	if (typeof value === "string") return value;
	let normalized;
	try {
		normalized = JSON.parse(JSON.stringify(value));
	} catch {
		return String(value);
	}
	if (typeof normalized === "string") return normalized;
	if (normalized === void 0) return "";
	const chunks = [];
	const tasks = [{
		kind: "value",
		value: normalized,
		depth: 0,
		compact: false
	}];
	for (let task = tasks.pop(); task !== void 0; task = tasks.pop()) {
		if (task.kind === "text") {
			chunks.push(task.text);
			continue;
		}
		const current = task.value;
		if (current === null || typeof current === "boolean" || typeof current === "number") {
			chunks.push(String(current));
			continue;
		}
		if (typeof current === "string") {
			chunks.push(JSON.stringify(current));
			continue;
		}
		const compact = task.compact || (task.depth + 1) * 2 > MAX_JSON_INDENT_CHARS;
		const childDepth = task.depth + 1;
		if (Array.isArray(current)) {
			chunks.push("[");
			if (current.length === 0) {
				chunks.push("]");
				continue;
			}
			tasks.push({
				kind: "text",
				text: compact ? "]" : `\n${JSON_INDENT.repeat(task.depth)}]`
			});
			for (let index = current.length - 1; index >= 0; index -= 1) {
				tasks.push({
					kind: "value",
					value: current[index],
					depth: childDepth,
					compact
				});
				tasks.push({
					kind: "text",
					text: compact ? index === 0 ? "" : "," : `${index === 0 ? "\n" : ",\n"}${JSON_INDENT.repeat(childDepth)}`
				});
			}
			continue;
		}
		if (typeof current === "object") {
			const record = current;
			const keys = Object.keys(record);
			chunks.push("{");
			if (keys.length === 0) {
				chunks.push("}");
				continue;
			}
			tasks.push({
				kind: "text",
				text: compact ? "}" : `\n${JSON_INDENT.repeat(task.depth)}}`
			});
			for (let index = keys.length - 1; index >= 0; index -= 1) {
				const key = keys[index];
				tasks.push({
					kind: "value",
					value: record[key],
					depth: childDepth,
					compact
				});
				tasks.push({
					kind: "text",
					text: compact ? `${index === 0 ? "" : ","}${JSON.stringify(key)}:` : `${index === 0 ? "\n" : ",\n"}${JSON_INDENT.repeat(childDepth)}${JSON.stringify(key)}: `
				});
			}
		}
	}
	return chunks.join("");
}
//#endregion
//#region src/host/codemode/retention.ts
/**
* 常驻执行环境的生命周期与会话级调用协调（对齐内核 `ptc.ts` 与 `PtcCalls`）。
*
* 部署把 `@deepseek-ai/dsh-ptc-runtime-node` 配成 `executionMode: persistent-in-memory` 时，
* 同一个 agent 的多次 `code_run` 会共用一个常驻 REPL：顶层变量、函数与 `import` 的模块
* 跨调用存活。可以不去用，但**不能只注册不释放**——常驻环境没有空闲过期，忘了释放会让子进程
* 活到进程结束。
*
* 所以这里把「传了 owner」与「注册了释放」写进同一个动作：结构性无法表达「传了却没释放」。
* 清理有三条路，覆盖所有生命周期终点与显式重置：
*
* 1. 挂在 **agent.ctx** 上的释放（对齐 `ptc.ts` 的 `stateOwners`）：展开 Cordis 包装链后按原初
*    runtime provider 去重登记 `agent.ctx.effect`，即使本包早已卸载，agent 销毁也会释放它的环境；
* 2. 挂在**插件**上的 teardown：卸载或热重载本包时先中止并排空在飞调用，再释放所有遗留环境；
* 3. 会话级 `PtcCalls` 协调：新调用进入前等待同会话已取消的前序调用与进行中的 `reset` 彻底排空，
*    避免前一次取消的收尾清理撞上后一次调用的 `assertIdle()`。
*
* @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/retention
*/
/** Cordis 服务包装链指向原初实现的符号描述。 */
const CORDIS_ORIGINAL_DESCRIPTION = "cordis.original";
/**
* 造一个常驻环境与会话调用协调管理器。
*
* @param runtimeOf - 读当前运行时的函数（每次调用重读，运行时可能晚于本插件挂载）。
* @returns 管理句柄。
*/
function createRetention(runtimeOf) {
	const live = /* @__PURE__ */ new Set();
	const released = /* @__PURE__ */ new WeakSet();
	const stateOwners = /* @__PURE__ */ new WeakMap();
	const calls = /* @__PURE__ */ new Map();
	const resets = /* @__PURE__ */ new Map();
	let disposed = false;
	const release = async (owner, options) => {
		const strict = options?.strict === true;
		if (!strict && released.has(owner)) return;
		released.add(owner);
		live.delete(owner);
		const runtime = runtimeOf();
		if (runtime?.release === void 0) return;
		try {
			await runtime.release(owner);
		} catch (error) {
			if (strict) {
				released.delete(owner);
				live.add(owner);
				throw error;
			}
		}
	};
	/** 在 `agent.ctx` 上按原初 runtime provider 去重挂一次释放钩子（对齐 `ptc.ts:669-684`）。 */
	const bindAgentLifecycle = (owner) => {
		const runtime = runtimeOf();
		if (runtime === void 0 || typeof runtime !== "object" || runtime === null) return;
		const ctx = owner.ctx;
		if (typeof ctx?.effect !== "function") return;
		let runtimes = stateOwners.get(owner);
		if (runtimes === void 0) {
			runtimes = /* @__PURE__ */ new WeakSet();
			stateOwners.set(owner, runtimes);
		}
		const provider = unwrapOriginalProvider(runtime);
		if (runtimes.has(provider)) return;
		try {
			ctx.effect(() => () => release(owner), "PTC retained environment");
			runtimes.add(provider);
		} catch {}
	};
	return {
		owner(agent) {
			const owner = typeof agent === "object" && agent !== null ? agent : fallbackOwner;
			released.delete(owner);
			live.add(owner);
			if (owner !== fallbackOwner) bindAgentLifecycle(owner);
			return owner;
		},
		release,
		async awaitPredecessors(agent, signal) {
			const key = sessionKeyOf(agent);
			if (key !== void 0) for (;;) {
				const reset = resets.get(key);
				if (reset !== void 0) {
					try {
						await reset.done;
					} catch (error) {
						throw new CodeRunFailedError("Program environment unavailable: " + messageOf$1(error) + ". Ask the host to reset it before running more code.");
					}
					continue;
				}
				const pending = [...calls.get(key) ?? []].filter((call) => call.signal.aborted);
				if (pending.length === 0) break;
				await Promise.all(pending.map((call) => call.done));
			}
			if (signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason ?? "tool call aborted"));
			if (disposed) throw new Error("PTC tool executor disposed");
		},
		trackRun(run) {
			const key = sessionKeyOf(run.agent);
			if (key === void 0) return () => void 0;
			let bucket = calls.get(key);
			if (bucket === void 0) {
				bucket = /* @__PURE__ */ new Set();
				calls.set(key, bucket);
			}
			for (const existing of bucket) if (existing.controller === run.controller) {
				existing.mode = run.mode;
				return () => {
					const current = calls.get(key);
					if (current !== void 0) {
						current.delete(existing);
						if (current.size === 0) calls.delete(key);
					}
					existing.resolveDone();
				};
			}
			let resolveDone = () => void 0;
			const done = new Promise((resolve) => {
				resolveDone = resolve;
			});
			const record = {
				controller: run.controller,
				signal: run.signal ?? run.controller.signal,
				...run.mode === void 0 ? {} : { mode: run.mode },
				done,
				resolveDone
			};
			bucket.add(record);
			return () => {
				const current = calls.get(key);
				if (current !== void 0) {
					current.delete(record);
					if (current.size === 0) calls.delete(key);
				}
				record.resolveDone();
			};
		},
		cancelOnModeChange(session, event) {
			if (typeof event !== "object" || event === null) return;
			const record = event;
			if (record.type !== "sandbox/mode") return;
			const mode = (typeof record.data === "object" && record.data !== null ? record.data : void 0)?.mode;
			if (typeof mode !== "string") return;
			const key = sessionKeyOf(session);
			if (key === void 0) return;
			for (const call of calls.get(key) ?? []) if (call.mode !== void 0 && call.mode !== mode) call.controller.abort(/* @__PURE__ */ new Error("sandbox mode changed"));
		},
		reset(agent, notify) {
			if (disposed) return Promise.reject(/* @__PURE__ */ new Error("PTC tool executor disposed"));
			const key = sessionKeyOf(agent) ?? fallbackOwner;
			const previous = resets.get(key);
			if (previous !== void 0 && !previous.settled) return previous.done;
			let resolveDone = () => void 0;
			let rejectDone = () => void 0;
			const done = new Promise((resolve, reject) => {
				resolveDone = resolve;
				rejectDone = reject;
			});
			done.catch(() => void 0);
			const resetRecord = {
				done,
				settled: false
			};
			resets.set(key, resetRecord);
			const active = [...calls.get(key) ?? []];
			for (const call of active) call.controller.abort(/* @__PURE__ */ new Error("PTC environment reset"));
			const owner = typeof agent === "object" && agent !== null ? agent : fallbackOwner;
			Promise.allSettled([Promise.resolve().then(() => release(owner, { strict: true })), ...active.map((call) => call.done)]).then((results) => {
				const failure = results.find((result) => result.status === "rejected");
				if (failure !== void 0 && failure.status === "rejected") throw failure.reason;
				notify?.();
			}).then(() => {
				resetRecord.settled = true;
				resets.delete(key);
				resolveDone();
			}, (error) => {
				resetRecord.settled = true;
				rejectDone(error);
			});
			return done;
		},
		async dispose() {
			disposed = true;
			const activeCalls = [...calls.values()].flatMap((bucket) => [...bucket]);
			for (const call of activeCalls) call.controller.abort(/* @__PURE__ */ new Error("PTC tool executor disposed"));
			await Promise.allSettled([...activeCalls.map((call) => call.done), ...[...resets.values()].map((reset) => reset.done)]);
			const owners = [...live];
			await Promise.all(owners.map((owner) => release(owner)));
		}
	};
}
/**
* 展开 Cordis 服务代理上的 `[symbols.original]` 链，定位原初 provider 对象。
*/
function unwrapOriginalProvider(runtime) {
	let current = runtime;
	for (let depth = 0; depth < 8; depth += 1) {
		let next;
		for (const sym of Object.getOwnPropertySymbols(current)) if (sym.description === CORDIS_ORIGINAL_DESCRIPTION) {
			next = current[sym];
			break;
		}
		if (typeof next !== "object" || next === null || next === current) break;
		current = next;
	}
	return current;
}
/**
* 一个会话的身份键（优先用 `session.id`，无 id 时退回会话对象本身）。
*/
function sessionKeyOf(value) {
	if (typeof value !== "object" || value === null) return void 0;
	const nested = value.session;
	const session = typeof nested === "object" && nested !== null ? nested : value;
	const id = session.id;
	if (typeof id === "string" && id.length > 0) return id;
	return session;
}
/** 一个抛出值的消息。 */
function messageOf$1(error) {
	return error instanceof Error ? error.message : String(error);
}
/** 没有 agent 的调用（例如服务级直调）共用的 owner。 */
const fallbackOwner = Object.freeze({ kind: "codemode-sessionless" });
//#endregion
//#region src/host/codemode/scope.ts
/**
* 工具归属判定：一个名字是**全局层**注册的，还是**本预设**注册的。
*
* ## 为什么要这么绕
*
* 注册表没有公开「某个工具注册在哪个作用域」的 API。`@deepseek-ai/dsh-scope` 把作用域标签
* 写在一个模块私有的 `Symbol('dsh.scope')` 上，链关系（parent）也在私有 WeakMap 里，
* 都不导出。能用的只有两件事：
*
* 1. 本包自己所在作用域的 key —— 按符号描述从 ctx 上扫出来（{@link findScopeKey}）；
* 2. 公开的 `ctx.tools.get(name)`（全局视图）与 `ctx.tools.get(name, key)`（该作用域视图）。
*
* 于是归属判定变成两次公开查询：
*
* - 全局视图能解析 → 全局层（MCP 服务端、profile 级 bundle）；
* - 只有本预设视图能解析 → 本预设自己注册的；
* - 两处都解析不到 → 只可能注册在本预设之下（agent 层）。
*
* 探测失败（本包被挂在 host 层而不是预设里）时返回 `enabled: false`：规则整体降级为
* 纯名字匹配，绝不因为读不到归属就误遮蔽。
*
* @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/scope
*/
/** 内核写作用域标签用的符号描述。 */
const SCOPE_SYMBOL_DESCRIPTION = "dsh.scope";
/**
* 从一个 ctx 上找出「本包所在作用域」的 key。
*
* Cordis 的 scoped context 把作用域标签写成自有（或原型上）的一个 symbol 属性，
* 描述是 `dsh.scope`。这里按描述扫，不猜符号本身——写法与参考实现一致，因为
* 直接 `import` 内核的 scope 包在 profile 插件里解析不到。
*
* @param ctx - 本包的行上下文。
* @returns 作用域 key；读不到时为 `undefined`。
*/
function findScopeKey(ctx) {
	if (typeof ctx !== "object" || ctx === null) return void 0;
	return scanForScope(ctx, 0);
}
/** 在对象自身及其原型链上找作用域标签（只看 symbol 属性，深度上限 4）。 */
function scanForScope(source, depth) {
	if (depth > 4) return void 0;
	let symbols;
	try {
		symbols = Object.getOwnPropertySymbols(source);
	} catch {
		return;
	}
	for (const symbol of symbols) {
		if (symbol.description !== SCOPE_SYMBOL_DESCRIPTION) continue;
		let value;
		try {
			value = source[symbol];
		} catch {
			continue;
		}
		if (typeof value === "object" && value !== null) return value;
	}
	const proto = Object.getPrototypeOf(source);
	if (proto === null || proto === Object.prototype) return void 0;
	return scanForScope(proto, depth + 1);
}
/**
* 为一个名字清单建立归属视图。
*
* @param tools - 工具注册表（结构探测，不看类身份）。
* @param scopeKey - 本预设的作用域 key；`undefined` 表示探测失败。
* @param names - 要判定的名字（通常是本步的模型可见清单）。
* @returns 归属视图；读不到任何归属时返回禁用视图。
*/
function resolveCatalogView(tools, scopeKey, names) {
	const registry = asRegistry(tools);
	if (scopeKey === void 0 || registry === void 0) return DISABLED_VIEW;
	const globalNames = /* @__PURE__ */ new Set();
	const presetNames = /* @__PURE__ */ new Set();
	for (const name of names) {
		if (typeof name !== "string" || name.length === 0) continue;
		if (probes(registry, name, void 0)) globalNames.add(name);
		if (probes(registry, name, scopeKey)) presetNames.add(name);
	}
	return {
		enabled: true,
		globalNames,
		presetNames
	};
}
/**
* 判定一个名字在**调用时**是否属于本预设之外的层。
*
* 拒绝路径（模型直呼被遮蔽的名字）没有当步清单可用，只能按同一个视图单独判一次；
* 判定规则与 {@link resolveCatalogView} 完全一致，两处因此不可能给出互相矛盾的结论。
*
* @param tools - 工具注册表。
* @param scopeKey - 本预设的作用域 key。
* @param name - 工具名。
* @returns 归属视图（只含这一个名字）。
*/
function resolveNameView(tools, scopeKey, name) {
	const registry = asRegistry(tools);
	if (scopeKey === void 0 || registry === void 0) return DISABLED_VIEW;
	const globalNames = /* @__PURE__ */ new Set();
	const presetNames = /* @__PURE__ */ new Set();
	if (probes(registry, name, void 0)) globalNames.add(name);
	if (probes(registry, name, scopeKey)) presetNames.add(name);
	return {
		enabled: true,
		globalNames,
		presetNames
	};
}
/** 一次公开查询：解析得到定义时为 `true`。 */
function probes(registry, name, scope) {
	try {
		return registry.get(name, scope) !== void 0;
	} catch {
		return false;
	}
}
/** 结构探测：读得到 `get` 就当注册表用。 */
function asRegistry(tools) {
	if (typeof tools !== "object" || tools === null) return void 0;
	if (typeof tools.get !== "function") return void 0;
	return tools;
}
//#endregion
//#region src/entry-codemode.ts
/**
* Code Mode 预设行 —— 本包自己的「原生工具 + 程序传输」呈现方式。
*
* 这一行挂在 `dispatch` 预设里（见 presets/dispatch/agent.cordis.yml 与 src/host/agent-preset.ts），
* 因此它注册的工具、它选中的 executor、它提供的提示词段都属于**这个预设的会话**，其它预设
* 完全不受影响。
*
* ## 它替掉了什么
*
* 内核的 `ptc` 呈现方式只把 `run_code` 交给模型，其余工具一律硬拒（UNKNOWN_TOOL），
* `standard` 又完全没有程序传输——「原生工具 + 程序」这个组合在内核里表达不出来。本行用
* `standard` 的原生工具面 + 自己的 `code_run` 把这个组合重建，再把预设清单以外的工具
* 挡在上下文之外，只留程序内可达。
*
* ## 四件事
*
* 1. 注册发现工具（list / search / describe / debug）；
* 2. 注册程序传输工具 `code_run`；
* 3. 选一个执行器：`describe()` 丢掉预设清单以外的名字，`execute()` 派发前拒绝模型直呼，
*    其余整批委托给内核原生执行器（完整策略 / 审批 / post-execute 管线）；
* 4. 提供**恒定**的 Code Mode 说明段，替换内核那份 SDK 声明段。
*
* @module @eddyskywalker/dsh-chatgpt-subscription/codemode
*/
/** Cordis 插件名。 */
const name = "codemode";
/** 依赖的服务。 */
const inject = ["tools", "systemPrompt"];
/** 决策环长度：只留给 `code_debug`。 */
const DEBUG_RING = 50;
/** 严格加宽阶梯（对齐 `@deepseek-ai/dsh-sandbox` 的 `WIDER_MODES`）。 */
const WIDER_SANDBOX_MODES = {
	"read-only": ["workspace-write", "danger-full-access"],
	"workspace-write": ["danger-full-access"]
};
/**
* 装配本行。
*
* @param ctx - 预设作用域上的行上下文。
* @param config - 行配置（{@link CodemodeConfig}）。
*/
function apply(ctx, config = {}) {
	const context = ctx;
	const log = (level, message) => {
		try {
			context.logger?.[level]?.(message);
		} catch {}
	};
	const tools = context.tools;
	const runtimeOf = () => {
		try {
			return context.get?.("ptcRuntime");
		} catch {
			return;
		}
	};
	/** 读一个内核服务（缺失或未挂载时为 undefined）。 */
	const serviceOf = (name) => {
		try {
			return context.get?.(name);
		} catch {
			return;
		}
	};
	/**
	* 取会话级运行授权：目录与文件策略都读内核服务，本行只转交、不自己造。
	*
	* `ptcRuntime.run()` 在 DSH 0.2.2 起要求已解析的策略与目录；缺了这两项，程序会带着部署
	* 默认值（通常是 read-only 与部署根目录）执行，或者干脆被运行时拒绝。老代 harness 没有这两个
	* 服务，返回 undefined 让它照旧兜底。
	*/
	const runAuthority = async (agent, signal) => {
		const authority = {};
		const session = typeof agent === "object" && agent !== null ? agent.session : void 0;
		const policy = serviceOf("sandboxPolicy");
		if (typeof policy?.resolve === "function") try {
			const resolved = policy.resolve(session === void 0 ? {} : { session });
			if (resolved !== void 0) authority.sandboxPolicy = resolved;
		} catch {}
		const directories = serviceOf("workingDirectory");
		if (agent !== void 0 && typeof directories?.ensure === "function") try {
			authority.cwd = await directories.ensure(agent, signal);
		} catch {}
		return authority;
	};
	const rules = createRules(config);
	const retention = createRetention(runtimeOf);
	if (typeof context.effect === "function") context.effect(() => () => {
		retention.dispose();
	}, "codemode retained environments");
	if (typeof context.on === "function") try {
		const off = context.on("session/event", retention.cancelOnModeChange, { global: true });
		if (typeof context.effect === "function") context.effect(() => () => {
			if (typeof off === "function") off();
		}, "codemode sandbox mode cancellation");
	} catch (error) {
		log("warn", "[codemode] could not subscribe to session/event; an in-flight code_run keeps running after the session sandbox mode changes: " + messageOf(error));
	}
	/**
	* 把一条子调用回放记录交给 `tools/ptc-dispatch-log` 瀑布（内核 `ptc.ts` 的同名钩子）。
	*
	* 监听器的失败必须在这里吞掉：它决定的只是日志副本长什么样，不是程序拿到的结果。内核
	* 用 `scopeTarget(tools, agent)` 当接收方；本包不依赖 `@deepseek-ai/dsh-scope`，直接以
	* `tools` 为接收方——作用域过滤由宿主自己的监听器完成。
	*/
	const shapeDispatchLog = async (dispatch) => {
		const waterfall = context.waterfall;
		if (typeof waterfall !== "function") return dispatch.content;
		try {
			const shaped = await waterfall.call(context, tools, "tools/ptc-dispatch-log", dispatch, () => Promise.resolve(dispatch.content));
			return Array.isArray(shaped) ? shaped : dispatch.content;
		} catch (error) {
			log("warn", "tools: ptc-dispatch-log listener failed for " + dispatch.name + ": " + messageOf(error) + "; logging the original settled content");
			return dispatch.content;
		}
	};
	const scopeKey = findScopeKey(ctx);
	if (rules.options.nativeScope && scopeKey === void 0) log("warn", "[codemode] no registry scope tag on this context: masking falls back to name rules only (" + rules.options.hiddenPrefixes.join(", ") + "). Mount this row inside an agent preset to hide every tool the preset does not own.");
	/** 最近一次 describe 收到的完整定义集（含被遮蔽的），作为无 `tools.definitions` 时的回退快照。 */
	let catalog = [];
	const debugRing = [];
	let firstDescribeLogged = false;
	/**
	* 解析当前调用方 agent 与步骤准入下的工具清单（对齐内核 `ptc.ts:662`）。
	*
	* 优先通过 `ctx.tools.definitions(agent, toolSet)` 实时读取调用方自己的可见集合（含
	* `agent.ctx` 专属工具与 `tools.restrict` 过滤），避免多会话并发时被另一个会话的
	* `describe()` 覆盖；测试替身未提供 `definitions` 时回退到最近一次 `catalog`。
	*/
	const resolveCatalog = (agent, toolSet) => {
		if (agent !== void 0 && typeof tools.definitions === "function") try {
			const defs = tools.definitions(agent, toolSet);
			if (Array.isArray(defs) && defs.length > 0) {
				const entries = defs.map(toCatalogEntry).filter((entry) => entry !== void 0);
				if (entries.length > 0) return entries;
			}
		} catch {}
		return catalog;
	};
	const escalateSandbox = async (input) => {
		const record = typeof input.standingPolicy === "object" && input.standingPolicy !== null ? input.standingPolicy : void 0;
		const effectiveMode = typeof record?.["mode"] === "string" ? record["mode"] : void 0;
		if (record === void 0 || effectiveMode === void 0) throw new CodemodeArgsError("sandbox_permissions and justification are not available for this PTC runtime");
		if (input.requestedMode === effectiveMode) return input.standingPolicy;
		if (!(WIDER_SANDBOX_MODES[effectiveMode] ?? []).includes(input.requestedMode)) throw new SandboxEscalationError(`sandbox escalation to "${input.requestedMode}" is not strictly wider than this call's current "${effectiveMode}" mode`, "SANDBOX_ESCALATION_INVALID_ARGUMENT");
		const approver = serviceOf("approval");
		if (typeof approver?.request !== "function") throw new SandboxEscalationError(`sandbox escalation to "${input.requestedMode}" requires approval, but no approval service is composed`, "SANDBOX_ESCALATION_UNAVAILABLE");
		if (input.agent === void 0) throw new SandboxEscalationError(`sandbox escalation to "${input.requestedMode}" requires approval, but the call has no agent to route it through`, "SANDBOX_ESCALATION_UNAVAILABLE");
		const outcome = await approver.request({
			agent: input.agent,
			toolName: input.toolName,
			callId: input.callId,
			reason: `escalate sandbox to ${input.requestedMode}: ${input.justification}`,
			displayReason: {
				en: `Allow this program to run once with ${input.requestedMode} access: ${input.justification}`,
				zh: `允许本次程序以 ${input.requestedMode} 权限单次运行：${input.justification}`
			},
			signal: input.signal
		});
		switch (outcome) {
			case "allowed-once": return {
				...record,
				mode: input.requestedMode
			};
			case "rejected": throw new SandboxEscalationError(`the user rejected escalating this program to "${input.requestedMode}"; it stays denied, so stop and explain instead of working around it`, "SANDBOX_ESCALATION_REJECTED");
			case "cancelled":
				input.signal.throwIfAborted();
				throw new SandboxEscalationError(`approval for escalating to "${input.requestedMode}" was cancelled`, "SANDBOX_ESCALATION_CANCELLED");
			case "unavailable": throw new SandboxEscalationError(`sandbox escalation to "${input.requestedMode}" requires approval, but no approval channel is available`, "SANDBOX_ESCALATION_UNAVAILABLE");
			default: throw new Error(`unexpected approval outcome: ${String(outcome)}`);
		}
	};
	const host = {
		catalog: (agent, toolSet) => resolveCatalog(agent, toolSet),
		runtime: runtimeOf,
		stateOwner: (agent) => retention.owner(agent),
		releaseOwner: (owner) => retention.release(owner),
		awaitPredecessors: (agent, signal) => retention.awaitPredecessors(agent, signal),
		runAuthority,
		escalateSandbox,
		createImageContext(content) {
			return createUserMessage({
				content,
				source: { kind: PLUGIN_MESSAGE_SOURCE_KIND }
			});
		},
		programImage(attachment, fallbackPath) {
			const runtime = runtimeOf();
			if (runtime === void 0 || runtime.language === "python") return void 0;
			if (typeof runtime.executionInstructions !== "string" || !runtime.executionInstructions.includes("inspect")) return;
			if (!isImageAttachmentRefLike(attachment)) return void 0;
			const resolveAccess = dshLlm["resolveImageAttachmentAccess"];
			if (typeof resolveAccess === "function") try {
				const attachments = serviceOf("attachments");
				const fsService = serviceOf("fs");
				const mapHostPath = typeof fsService?.processPathFromHostPath === "function" ? (hostPath) => fsService.processPathFromHostPath(hostPath) : void 0;
				const access = attachments !== void 0 && mapHostPath !== void 0 ? resolveAccess(attachments, mapHostPath, attachment) : resolveAccess.length <= 1 ? resolveAccess(attachment) : void 0;
				if (typeof access?.readonlyPath === "string" && access.readonlyPath.length > 0) return new PtcImageLike(access.readonlyPath, attachment);
			} catch {}
			if (typeof fallbackPath === "string" && fallbackPath.length > 0) return new PtcImageLike(fallbackPath, attachment);
		},
		trackRun: (run) => retention.trackRun(run),
		shapeDispatchLog,
		async callTool(request) {
			const call = {
				type: "tool-call",
				id: request.callId,
				name: request.name,
				arguments: stringifyArguments(request.args)
			};
			let batch;
			try {
				batch = await tools.execute({
					calls: [call],
					signal: request.signal,
					...request.agent === void 0 ? {} : { agent: request.agent },
					...request.toolSet === void 0 ? {} : { toolSet: request.toolSet }
				});
			} catch (error) {
				return { error: messageOf(error) };
			}
			const result = batch.results?.[0]?.result;
			if (result === void 0) return { error: "sub-call produced no result" };
			const content = result.content ?? [];
			const additionalContexts = Array.isArray(batch.additionalContexts) && batch.additionalContexts.length > 0 ? batch.additionalContexts : void 0;
			if (result.isError === true) return {
				error: errorTextOf(result),
				content,
				...errorInfoOf(result),
				...additionalContexts === void 0 ? {} : { additionalContexts }
			};
			const meta = result.meta;
			return {
				...result.value !== void 0 ? { value: result.value } : { text: textOf(result.content) },
				content,
				...meta === void 0 ? {} : { meta },
				...additionalContexts === void 0 ? {} : { additionalContexts },
				...batch.concluded === true ? { concluded: true } : {}
			};
		}
	};
	for (const definition of createDiscoveryDefinitions(rules, () => currentCatalogSnapshot() ?? catalog, () => debugRing)) tools.register(definition);
	tools.register(createTransportDefinition(host, rules));
	if (typeof tools.setExecutor !== "function") {
		log("warn", "[codemode] this DSH build has no ctx.tools.setExecutor(); Code Mode requires DSH 0.2.2 or later. Switch this session to the built-in ptc preset.");
		return;
	}
	const delegate = new NativeToolExecutor(ctx);
	const view = () => resolveCatalogView(tools, scopeKey, catalog.map((entry) => entry.name));
	const executor = createCodemodeExecutor(ctx, rules, {
		delegate,
		view,
		viewForName: (toolName) => resolveNameView(tools, scopeKey, toolName),
		sectionText: () => {
			const runtime = runtimeOf();
			return buildCodemodeSectionText({
				runToolName: rules.options.runToolName,
				metaTools: rules.options.metaTools,
				language: runtime?.language,
				programFormat: runtime?.programFormat,
				nativeToolsOnly: rules.options.nativeToolsOnly,
				nativeTools: rules.options.nativeTools
			});
		},
		onCatalog: (definitions) => {
			catalog = definitions.map(toCatalogEntry).filter((entry) => entry !== void 0);
		},
		async reset(agent) {
			const runtime = runtimeOf();
			if (runtime === void 0) throw new Error("codemode: no PTC runtime is mounted (ctx.ptcRuntime); the program transport is unavailable");
			if (!runtime.retainsState) throw new CodeResetFailedError("The PTC runtime does not retain an environment");
			try {
				await retention.reset(agent, () => {
					const inject = typeof agent === "object" && agent !== null ? agent.inject : void 0;
					if (typeof inject === "function") inject.call(agent, createUserMessage({
						content: [{
							type: "text",
							text: "Program environment reset; retained variables cleared. Completed tool effects remain."
						}],
						source: { kind: PLUGIN_MESSAGE_SOURCE_KIND }
					}));
				});
			} catch (error) {
				throw new CodeResetFailedError("Program environment reset failed: " + messageOf(error) + ". State may not be cleared; retry the host reset before running more code.");
			}
		},
		onDescribe: (decision) => {
			const hidden = summarizeHidden(decision.masked);
			debugRing.push({
				at: (/* @__PURE__ */ new Date()).toISOString(),
				visible: decision.visible,
				hidden
			});
			while (debugRing.length > DEBUG_RING) debugRing.shift();
			const namespaces = hidden.namespaces.map((entry) => entry.namespace + "=" + String(entry.count)).join(", ");
			const line = "[codemode] masked " + String(hidden.total) + " non-standard tool(s)" + (namespaces === "" ? "" : " (" + namespaces + ")") + "; request tools: " + decision.visible.join(", ");
			if (!firstDescribeLogged) {
				firstDescribeLogged = true;
				log("info", line);
			} else log("debug", line);
		}
	});
	tools.setExecutor(executor);
	const scopeNote = scopeKey === void 0 ? "" : ", everything outside this preset scope";
	log("info", "[codemode] active: transport [" + rules.options.runToolName + "], discovery [" + rules.options.metaTools.join(", ") + "], hiding [" + rules.options.hiddenPrefixes.join(", ") + "]" + scopeNote);
}
/** 把一个工具定义投影成程序清单条目。 */
function toCatalogEntry(definition) {
	if (typeof definition !== "object" || definition === null) return void 0;
	const record = definition;
	const toolName = record["name"];
	if (typeof toolName !== "string" || toolName.length === 0) return void 0;
	const description = typeof record["description"] === "string" ? record["description"] : "";
	const safe = record["isConcurrencySafe"];
	const declaredOutput = record["output"];
	const output = typeof declaredOutput === "object" && declaredOutput !== null ? declaredOutput.schema : void 0;
	return {
		name: toolName,
		description,
		parameters: record["parameters"],
		...output === void 0 ? {} : { output },
		...typeof safe === "function" ? { isConcurrencySafe: safe } : {}
	};
}
/** 参数序列化成线上形状（`ToolCallBlock.arguments` 是字符串）。 */
function stringifyArguments(args) {
	if (args === void 0) return "{}";
	try {
		return JSON.stringify(args);
	} catch {
		return "{}";
	}
}
/** 一条失败结果的面向前模型文本。 */
function errorTextOf(result) {
	const message = typeof result.error?.message === "string" ? result.error.message : void 0;
	if (message !== void 0 && message.length > 0) return message;
	const text = textOf(result.content);
	return text.length > 0 ? text : "tool call failed";
}
/**
* 读出结构化失败身份。
*
* 内核把 `result.error.info` 原样放进回放事件的 `error` 字段；缺任一必填项时给空
* 对象，让调用方可以无条件展开。
*
* @param result - 一条失败结果。
* @returns 带 `errorInfo` 的对象，或空对象。
*/
function errorInfoOf(result) {
	const info = result.error?.info;
	if (info === void 0 || info === null) return {};
	const name = nonEmptyString(info.name);
	const code = nonEmptyString(info.code);
	if (name === void 0 || code === void 0) return {};
	const reason = nonEmptyString(info.reason);
	return { errorInfo: {
		name,
		code,
		...reason === void 0 ? {} : { reason }
	} };
}
/** 非空字符串，或 `undefined`。 */
function nonEmptyString(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
/** 把内容块里的文本拼起来。 */
function textOf(content) {
	if (!Array.isArray(content)) return "";
	const parts = [];
	for (const block of content) {
		if (typeof block !== "object" || block === null) continue;
		const record = block;
		if (record["type"] === "text" && typeof record["text"] === "string") parts.push(record["text"]);
	}
	return parts.join("\n");
}
/** 一个抛出值的消息。 */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}
//#endregion
export { apply, inject, name };
