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
import { HarnessError } from '@deepseek-ai/dsh-llm';
import type { CodemodeRules } from './rules.ts';
/**
 * 读当前程序运行的清单快照。
 *
 * @returns 程序运行期间是这次运行的快照；程序之外为 `undefined`。
 */
export declare function currentCatalogSnapshot(): readonly CatalogEntry[] | undefined;
/** 传输工具名（与 {@link DEFAULT_RUN_TOOL_NAME} 一致，导出方便测试引用）。 */
export declare const TRANSPORT_TOOL_NAME = "code_run";
/** 允许单次提权的目标沙箱模式（对齐 `@deepseek-ai/dsh-sandbox` 的 `ESCALATION_TARGETS`）。 */
export declare const ESCALATION_TARGETS: readonly ["workspace-write", "danger-full-access"];
export type EscalationTargetMode = (typeof ESCALATION_TARGETS)[number];
/**
 * 子调用配额耗尽时的宿主中止原因（对齐 `@deepseek-ai/dsh-tool-executor-ptc` 的 `ToolCallLimitExceededError`）。
 *
 * 超出的那一次调用不会派发；结算阶段识别此错误并保留完整诊断，防止常驻模式下的泛化取消文案吞掉真实原因。
 */
export declare class ToolCallLimitExceededError extends Error {
    constructor(limit: number, callNumber: number, callsPerMinute: number, runToolName?: string);
}
/**
 * 程序运行自身失败时抛出的结构化错误（对齐内核 `CodeRunFailedError`，`code: 'CODE_RUN_FAILED'`）。
 */
export declare class CodeRunFailedError extends HarnessError {
    constructor(message: string, options?: ErrorOptions);
}
/**
 * 常驻环境重置不支持或失败时抛出的结构化错误（对齐内核 `CodeResetFailedError`，`code: 'CODE_RESET_FAILED'`）。
 */
export declare class CodeResetFailedError extends HarnessError {
    constructor(message: string);
}
/**
 * Code Mode 参数校验失败（对齐 `@deepseek-ai/dsh-tools` 的 `ToolArgsError`，`code: 'INVALID_ARGS'`）。
 */
export declare class CodemodeArgsError extends HarnessError {
    readonly violations: readonly string[];
    constructor(message: string);
}
/**
 * Code Mode 缺少必须宿主上下文时抛出的结构化错误（对齐 `@deepseek-ai/dsh-tools` 的 `ToolContextUnavailableError`）。
 */
export declare class CodemodeContextUnavailableError extends HarnessError {
    constructor(message: string, options?: ErrorOptions);
}
/** 沙箱提权结构化错误码（对齐 `@deepseek-ai/dsh-sandbox` 的 `SandboxEscalationErrorCode`）。 */
export type SandboxEscalationErrorCode = 'SANDBOX_ESCALATION_INVALID_ARGUMENT' | 'SANDBOX_ESCALATION_UNAVAILABLE' | 'SANDBOX_ESCALATION_REJECTED' | 'SANDBOX_ESCALATION_CANCELLED';
/**
 * 单次沙箱提权未获准时抛出的结构化错误（对齐 `@deepseek-ai/dsh-sandbox` 的 `SandboxEscalationError`）。
 */
export declare class SandboxEscalationError extends HarnessError {
    readonly code: SandboxEscalationErrorCode;
    constructor(message: string, code: SandboxEscalationErrorCode);
}
/** 程序里可调用的一个工具（结构描述，只读需要的字段）。 */
export interface CatalogEntry {
    /** 工具名。 */
    readonly name: string;
    /** 面向模型的描述。 */
    readonly description: string;
    /** 完整参数 JSON Schema。 */
    readonly parameters: unknown;
    /** 工具声明的输出 JSON Schema（没有声明时省略）。 */
    readonly output?: unknown;
    /** 并发分类（内核约定：只有 true 表示可并发）。 */
    readonly isConcurrencySafe?: (args: unknown) => boolean;
}
/**
 * 一次运行拿到的会话级授权。
 *
 * 两项都取自**会话**而不是部署默认值：文件策略决定程序拿到的沙盒模式与写根，目录决定程序
 * 从哪里开始（`cd` 过的会话不会退回初始目录）。取不到就留空，交给内核兜底。
 */
export interface RunAuthority {
    /** 会话当前工作目录。 */
    readonly cwd?: string;
    /** 会话级文件策略。 */
    readonly sandboxPolicy?: unknown;
}
/** 单次程序沙箱提权的请求入参。 */
export interface SandboxEscalationInput {
    /** 目标沙箱模式。 */
    readonly requestedMode: EscalationTargetMode;
    /** 模型给出的单句理由。 */
    readonly justification: string;
    /** 会话当前的生效策略对象。 */
    readonly standingPolicy: unknown;
    /** 调用方 agent。 */
    readonly agent: unknown;
    /** 本次外层调用 id。 */
    readonly callId: string;
    /** 传输工具名。 */
    readonly toolName: string;
    /** 取消信号。 */
    readonly signal: AbortSignal;
}
/** 一条子调用回放记录的内容投影（内核 `tools/ptc-dispatch-log` 瀑布的入参）。 */
export interface DispatchLogShape {
    /** 调用方 agent。 */
    readonly agent: unknown;
    /** 子调用的工具名。 */
    readonly name: string;
    /** 已规范化的子调用参数。 */
    readonly arguments: unknown;
    /** 子调用是否失败。 */
    readonly isError: boolean;
    /** 已裁剪的面向前模型内容块。 */
    readonly content: readonly unknown[];
}
/** 一只在飞程序运行的登记信息：入口据此响应会话级沙箱策略变更并协调前序取消排空。 */
export interface ActiveRunHandle {
    /** 调用方 agent（入口用它定位会话）。 */
    readonly agent: unknown;
    /** 这轮运行的取消入口：abort 会连同程序与已排队子调用一起停下。 */
    readonly controller: AbortController;
    /** 融合了外层取消与本轮 controller 的信号，供前序排空判据读取。 */
    readonly signal?: AbortSignal;
    /** 这轮运行生效的沙箱模式；`undefined` 表示运行时不接管沙箱模式。 */
    readonly mode?: string;
}
/** 程序的运行环境句柄：由入口提供，传输层只调用。 */
export interface CodemodeHost {
    /** 当前可调用的工具清单（支持按调用方 agent 与步骤 toolSet 动态解析，含被遮蔽工具）。 */
    catalog(agent?: unknown, toolSet?: unknown): readonly CatalogEntry[];
    /** 执行一次子调用（内部走 `ctx.tools.execute()`）。 */
    callTool(request: CallToolRequest): Promise<CallToolOutcome>;
    /** 读 PTC 运行时（结构探测）。 */
    runtime(): PtcRuntimeLike | undefined;
    /** 常驻环境的 owner（缺省用调用方 agent 当 owner）。 */
    stateOwner(agent: unknown): object;
    /** 程序结束时释放 owner 的常驻环境。 */
    releaseOwner(owner: object): Promise<void>;
    /**
     * 新调用进入前等待同会话已取消的前序运行与进行中的环境重置排空（对齐 `PtcCalls.run`）。
     */
    awaitPredecessors?(agent: unknown, signal: AbortSignal): Promise<void>;
    /**
     * 取这次运行的会话级授权（目录 + 文件策略）。
     *
     * 老代 harness 没有 `sandboxPolicy` / `workingDirectory` 服务，此时返回 `undefined`，
     * 由 `runtime.resolve()` 或运行时自身兜底即可。
     */
    runAuthority?(agent: unknown, signal: AbortSignal): Promise<RunAuthority | undefined> | RunAuthority | undefined;
    /**
     * 审批并应用单次沙箱提权（返回替换了 `mode` 的新策略对象）。
     */
    escalateSandbox?(input: SandboxEscalationInput): Promise<unknown>;
    /**
     * 将携带图片块的子调用内容包装成可投递给 `exec.deferContext` 的合法用户消息。
     */
    createImageContext?(content: readonly unknown[]): unknown;
    /**
     * 将图片附件包装成程序内可操作的一等公民 `PtcImage` 对象（DSH 0.2.2-rc.2+ TypeScript 运行时）。
     *
     * 返回 `undefined` 时保持工具原始返回值，并通过 `deferContext` 直接附带图片上下文。
     */
    programImage?(attachment: unknown, fallbackPath?: string): unknown;
    /**
     * 重写一条子调用回放记录的内容块（内核 `tools/ptc-dispatch-log` 瀑布）。
     *
     * 实现**必须**自己吞掉监听器的失败并回落到原始内容（内核 `ptc.ts` 同此）：这里决定的
     * 只是日志长什么样，落盘失败不许影响程序结果。
     */
    shapeDispatchLog?(dispatch: DispatchLogShape): Promise<readonly unknown[]>;
    /**
     * 登记一只在飞的运行，返回的 disposer 在运行结算时调用。
     *
     * 入口靠它拿到「这一轮跑在哪个会话、生效模式是什么、怎么取消」，从而在会话的
     * `sandbox/mode` 事件与这轮运行不一致时取消它。
     */
    trackRun?(run: ActiveRunHandle): () => void;
}
/** 一次子调用请求。 */
export interface CallToolRequest {
    /** 工具名。 */
    readonly name: string;
    /** 已校验的参数对象。 */
    readonly args: unknown;
    /** 子调用 id（`<outer>:ptc:<n>`）。 */
    readonly callId: string;
    /** 取消信号（已带嵌套标记）。 */
    readonly signal: AbortSignal;
    /** 调用方 agent。 */
    readonly agent: unknown;
    /** 步骤准入集合。 */
    readonly toolSet: unknown;
}
/** 一次子调用的结果。 */
export interface CallToolOutcome {
    /** 失败时的错误文本。 */
    readonly error?: string;
    /** 成功时的值。 */
    readonly value?: unknown;
    /** 成功时的文本内容（没有 value 时用它）。 */
    readonly text?: string;
    /**
     * 面向前模型的内容块，原样进回放事件。
     *
     * 程序拿的是 `value` / `text`，这两条是给**界面**与**图片附件传递**的。
     */
    readonly content?: readonly unknown[];
    /** 工具自带的展示元数据，原样进回放事件。 */
    readonly meta?: unknown;
    /** 失败身份（名称 / 业务码 / 原始细节），原样进回放事件。 */
    readonly errorInfo?: {
        readonly name: string;
        readonly code: string;
        readonly reason?: string;
    };
    /** 子调用产生的延迟上下文（如催促消息），转交给外层步骤。 */
    readonly additionalContexts?: readonly unknown[];
    /** 子调用是否要求结束当前回合（如用户撤回审批）。 */
    readonly concluded?: boolean;
}
/** 一次运行请求（也覆盖 {@link PtcRuntimeLike.resolve} 的产物）。 */
export interface PtcRunRequestLike {
    /** 程序源码。 */
    readonly program: string;
    /** 程序里可见的绑定命名空间。 */
    readonly bindings: readonly unknown[];
    /** 常驻环境的 owner。 */
    readonly stateOwner?: object;
    /** 程序起点目录。 */
    readonly cwd?: string;
    /** 已解析的文件策略（DSH 0.2.2 起 `run()` 只接受 resolve() 的产物）。 */
    readonly sandboxPolicy?: unknown;
    /** 超时预算；`null` 表示不限。 */
    readonly timeoutMs?: number | null;
    /** 取消信号。 */
    readonly signal?: AbortSignal;
}
/** PTC 运行时里本模块会读到的那部分（结构契约）。 */
export interface PtcRuntimeLike {
    /** 源码语言（`typescript` / `python`）。 */
    readonly language?: string;
    /** 程序形态（`function-body` / `repl`）。 */
    readonly programFormat?: string;
    /** 运行时附加的执行说明文本。 */
    readonly executionInstructions?: string;
    /** 运行时是否执行沙箱隔离（非 `undefined` 表示启用）。 */
    readonly sandboxMode?: unknown;
    /** 运行时是否保留跨次执行状态。 */
    readonly retainsState?: boolean;
    /** 超时预算。 */
    readonly timeout?: {
        readonly defaultMs: number;
        readonly maxMs: number;
    };
    /** 常驻状态释放。 */
    release?(owner: object): Promise<void>;
    /**
     * 解析目录、超时与文件策略。
     *
     * DSH 0.2.2 起内核把「解析」与「执行」拆开：`run()` 只接受这一步的产物，直接喂原始请求
     * 会抛 `ptc-runtime-node: run requires a resolved sandbox policy`。老代运行时没有这个方法，
     * 那时 `run()` 自己兜底。
     */
    resolve?(request: PtcRunRequestLike): PtcRunRequestLike;
    /** 执行一段程序。 */
    run(request: PtcRunRequestLike): Promise<PtcRunResultLike>;
}
/** 沙箱执行状态摘要。 */
export interface PtcSandboxSummary {
    readonly mode: string;
    readonly denied: boolean;
    readonly enforcement?: 'full' | 'partial';
}
/** 运行时有序输出流中的单个输出块（DSH 0.2.2-rc.2+ `inspect` / `console` / `PtcImage`）。 */
export type PtcOutputBlock = {
    readonly type: 'text';
    readonly text: string;
} | {
    readonly type: 'image';
    readonly attachment: unknown;
};
/** 一次程序运行的结果（同时兼容旧代 `logs: string[]` 与新代 `output: PtcOutputBlock[]`）。 */
export interface PtcRunResultLike {
    /** 程序返回值。 */
    readonly value?: unknown;
    /** 旧代（<= 0.2.2-rc.1）捕获的日志行。 */
    readonly logs?: readonly string[];
    /** 新代（0.2.2-rc.2+）有序图文混排输出块。 */
    readonly output?: readonly PtcOutputBlock[];
    /** 失败信息。 */
    readonly error?: {
        readonly kind: string;
        readonly message: string;
    };
    /** 文件策略与观察到的拒绝。 */
    readonly sandbox?: PtcSandboxSummary;
}
/** 一次传输调用的规范化结果。 */
export interface TransportOutput {
    /** 程序捕获的输出。 */
    readonly logs: readonly string[];
    /** 程序返回值。 */
    readonly result?: unknown;
    /** 文件沙箱观察。 */
    readonly sandbox?: PtcSandboxSummary;
}
/** 与 `@deepseek-ai/dsh-ptc-runtime` 的 `PTC_IMAGE_TAG` 对齐的跨包协议符号。 */
export declare const PTC_IMAGE_TAG: unique symbol;
/** 图片附件引用结构（对齐 `@deepseek-ai/dsh-llm` 的 `ImageAttachmentRef`）。 */
export interface PtcImageAttachmentRefLike {
    readonly kind: 'image-attachment';
    readonly attachmentId: string;
    readonly mediaType: string;
    readonly width: number;
    readonly height: number;
    readonly byteLength: number;
}
/**
 * 程序内一等公民图片句柄（协议兼容 `@deepseek-ai/dsh-ptc-runtime` 的 `PtcImage`）。
 *
 * `ptc-runtime-node` 的 `encodeWireValue` 通过 `Symbol.for('dsh.ptc.image') === true` + `path` + `attachment`
 * 判定图片句柄并在 worker 侧还原为 `PtcImage` 实例，使程序可读 `.path` / `.width` / `.height` 并传给 `inspect(img)`。
 */
export declare class PtcImageLike {
    readonly [PTC_IMAGE_TAG] = true;
    readonly path: string;
    readonly attachment: PtcImageAttachmentRefLike;
    constructor(path: string, attachment: PtcImageAttachmentRefLike);
    get attachmentId(): string;
    get mediaType(): string;
    get width(): number;
    get height(): number;
}
/** 判定一个值是否为合法的 `ImageAttachmentRef`。 */
export declare function isImageAttachmentRefLike(value: unknown): value is PtcImageAttachmentRefLike;
export declare function isReplFormat(programFormat: string | undefined): boolean;
/**
 * 造 `code_run` 的工具定义。
 *
 * @param host - 运行环境句柄。
 * @param rules - 已归一化的规则。
 * @returns 可直接交给 `ctx.tools.register()` 的原始定义。
 */
export declare function createTransportDefinition(host: CodemodeHost, rules: CodemodeRules): {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
    output: {
        schema: {
            type: string;
            additionalProperties: boolean;
            required: string[];
            properties: {
                logs: {
                    type: string;
                    items: {
                        type: string;
                    };
                };
                result: {};
                sandbox: {
                    type: string;
                    additionalProperties: boolean;
                    required: string[];
                    properties: {
                        mode: {
                            type: string;
                        };
                        denied: {
                            type: string;
                        };
                        enforcement: {
                            type: string;
                            enum: string[];
                        };
                    };
                };
            };
        };
        render: (_args: unknown, value: TransportOutput) => {
            readonly [key: string]: unknown;
            readonly type: string;
        }[];
        presentationMeta: () => {
            language: string;
        };
    };
    projectContent(exec: unknown, toolResult: unknown): unknown[] | undefined;
    presentCall(args: unknown): {
        card: "generic";
        title: string;
        kind: "execute";
        rawInput: string;
    } | undefined;
    execute(args: unknown, exec: TransportExecution): Promise<TransportOutput>;
};
/** 一次传输调用的执行上下文（结构描述）。 */
export interface TransportExecution {
    /** 本次调用的 id。 */
    readonly callId: string;
    /** 取消信号。 */
    readonly signal: AbortSignal;
    /** 调用方 agent。 */
    readonly agent?: unknown;
    /** 步骤准入集合。 */
    readonly toolSet?: unknown;
    /** 附加延迟上下文（图片块、催促通知等）。 */
    deferContext?(message: unknown): void;
    /** 请求在当前批结算后结束回合。 */
    concludeTurn?(): void;
}
/** 校验单次沙箱提权参数配对（对齐 `@deepseek-ai/dsh-sandbox` 的 `validateEscalationArgs`）。 */
export declare function validateEscalationArgs(sandboxPermissions: unknown, justification: unknown): {
    sandboxPermissions?: EscalationTargetMode;
    justification?: string;
};
/**
 * 在常驻 REPL（`repl` / `scoped-repl` / `script`）模式下自动剥离模型误写的末尾顶层 `return`。
 *
 * DSH 0.2.2-rc.2 起常驻模式默认使用 `scoped-repl`（直接作为顶层脚本求值，不再套外层 `async function`），
 * 顶层 `return` 会触发编译期 `SyntaxError: Return statement is not allowed here`。此函数仅在最后一条
 * 顶层语句（括号深度为 0）以 `return` 开头且其后无其他顶层语句时，将其安全改写为顶层末尾表达式（若以
 * `{` 开头则包裹 `(...)` 避免被解析为代码块），既保住顶层绑定跨调用存活，又保留末尾表达式的完成值。
 */
export declare function sanitizeReplTopLevelReturn(code: string, programFormat: string | undefined, language: string | undefined): string;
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
export declare function normalizeSubCallArgs(entry: CatalogEntry | undefined, value: unknown): unknown;
//# sourceMappingURL=transport.d.ts.map