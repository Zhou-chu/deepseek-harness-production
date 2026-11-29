/**
 * `subagent` / `subagent_fork` 在对话流里的**派发卡片**。
 *
 * ## 为什么要有这张卡
 *
 * DSH 的通用工具行把调用参数当纯文本铺开，而派发的参数是一段 `dsh-mandate-v2`
 * 围栏 + JSON 头 + 任务正文：几十行挤在窄栏里，brief / run / 路由 / 边界谁也扫不出来，
 * 而一旦被守卫拒，拒绝码又埋在那团文本里。这张卡把头部拆成结构，把结果与
 * `MANDATE_*` 拒绝码单独留在醒目位置。
 *
 * ## 一旦占用 key，整行就是我们渲染
 *
 * `tool.call.toolview` 是按工具名键控的槽，「占用即替换」。所以**结果文本必须自己画**
 * （被拒的调用只有那段错误是唯一有用信息），并且保留一个「原始参数」开关：
 * 出问题时能拿到完整证据，不因为换了呈现而丢信息。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/dispatch-ledger/MandateToolView
 */
import { type DispatchLedgerLocaleKey } from './locales.ts';
/** 结果内容块（只用到文本）。 */
export interface MandateContentBlock {
    readonly type?: string;
    readonly text?: string;
}
/** 槽传给视图的那份 phase 数据。 */
export interface MandateBlock {
    readonly callId?: string;
    readonly phase?: 'preparing' | 'start' | 'result' | string;
    readonly kind?: string;
    readonly isError?: boolean;
    readonly content?: readonly MandateContentBlock[];
    readonly argsRaw?: string;
    readonly call?: {
        readonly name?: string;
        readonly argsRaw?: string;
    };
    readonly args?: {
        readonly text?: (key: string) => unknown;
        readonly complete?: (key: string) => boolean;
    };
}
/** 展开状态（复用宿主传下来的 `useDisclosure`）。 */
export interface MandateDisclosure {
    readonly expanded: boolean;
    readonly toggle: () => void;
}
/** 卡片收到的 props（槽位环境另带若干字段）。 */
export interface MandateToolViewProps {
    readonly callId?: string;
    readonly toolName?: string;
    readonly phase?: string;
    readonly block?: MandateBlock;
    readonly useDisclosure?: (() => MandateDisclosure) | undefined;
    readonly t?: ((key: DispatchLedgerLocaleKey) => string) | undefined;
    readonly [key: string]: unknown;
}
/** 从原始参数 JSON 或流式参数视图里读出参数对象。 */
export declare function mandateArgsOf(block: MandateBlock): Record<string, unknown>;
/** 一份拆开的派发：头部（解析失败时为 null）、正文、以及原始提示词。 */
export interface ParsedDispatch {
    readonly header: Record<string, unknown> | null;
    readonly body: string;
    readonly rawPrompt: string;
}
/**
 * 拆开 `subagent.prompt`：围栏在最前面时解析头部，其后是任务正文。
 * @param prompt - 提示词原文。
 * @returns 头部、正文与原文。
 */
export declare function parseDispatchPrompt(prompt: string): ParsedDispatch;
/** 结果区文本：成功是「started subagent …」，被拒是整段拒绝说明。 */
export declare function mandateResultText(block: MandateBlock): string;
/** 派发卡片。 */
export declare function MandateToolView(props: MandateToolViewProps): React.JSX.Element;
//# sourceMappingURL=MandateToolView.d.ts.map