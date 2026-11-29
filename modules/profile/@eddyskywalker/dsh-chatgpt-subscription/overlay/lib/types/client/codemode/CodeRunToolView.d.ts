/**
 * `code_run` 在对话流中的语法高亮工具行组件 —— 对齐宿主内置 PTC `run_code` 的呈现体验。
 *
 * ## 与宿主 `run_code` 一致的四点设计
 *
 * 1. **标题行**：代码图标 `</>` + 本地化标题「代码 / Code」+ `description` 摘要（不再出现
 *    `工具 · code_run · ...`），直接接入框架传入的 `useDisclosure` 控制展开/收起；
 * 2. **源码区**：提取 `args.code` 纯源码文本（剥离外层 JSON 参数包装），提供语言标识
 *    （`typescript` / `python`）、自动换行切换与一键复制源码按钮，并使用宿主 `--shiki-*`
 *    主题色进行语法高亮；
 * 3. **输出区**：已结算结果独立展示在下方 `输出` 卡片中（无结果文本时不画空卡片），子调用由外层
 *    `ToolCallTree` 通过 `tool/ptc-dispatch` 自动挂载在本行下方；
 * 4. **三阶段支持**：覆盖 `preparing`（流式生成参数）、`start`（执行中）与 `result`（成功/失败/停止）。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/codemode/CodeRunToolView
 */
import { type LocaleKey } from '../locales.ts';
export interface CodeRunBlockContent {
    readonly type?: string;
    readonly text?: string;
    readonly [key: string]: unknown;
}
export interface CodeRunBlock {
    readonly callId?: string;
    readonly phase?: 'preparing' | 'start' | string;
    readonly kind?: string;
    readonly isError?: boolean;
    readonly error?: {
        readonly name?: string;
        readonly code?: string;
        readonly reason?: unknown;
    };
    readonly content?: readonly CodeRunBlockContent[];
    readonly argsRaw?: string;
    readonly call?: {
        readonly name?: string;
        readonly argsRaw?: string;
    };
    readonly args?: {
        readonly text?: (key: string) => unknown;
        readonly complete?: (key: string) => boolean;
    };
    readonly meta?: unknown;
}
export interface CodeRunDisclosure {
    readonly expanded: boolean;
    readonly toggle: () => void;
}
export interface CodeRunToolViewProps {
    readonly callId?: string;
    readonly toolName?: string;
    readonly phase?: 'preparing' | 'start' | 'result' | string;
    readonly block: CodeRunBlock;
    readonly useDisclosure?: (() => CodeRunDisclosure) | undefined;
    readonly inspect?: (() => void) | undefined;
    readonly t?: ((key: LocaleKey) => string) | undefined;
    readonly [key: string]: unknown;
}
/** 从流式参数视图或完整 JSON 中读取字段（与 `ProgressRow` / `MinimaxVideoToolView` 一致）。 */
export declare function extractCodeRunArgs(block: CodeRunBlock): {
    code: string | null;
    description: string;
    rawFallback: string | null;
};
/** 展平已结算结果的内容块（对齐宿主 `resultText`）。 */
export declare function flattenCodeRunOutput(block: CodeRunBlock): string | null;
export declare function CodeRunToolView(props: CodeRunToolViewProps): React.JSX.Element;
//# sourceMappingURL=CodeRunToolView.d.ts.map