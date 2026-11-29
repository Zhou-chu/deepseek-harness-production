/**
 * `minimax_generate_video` 在对话流里的工具卡片。
 *
 * ## 解剖结构照抄同一仓库的生图卡片
 *
 * 状态点 + 标题 + 摘要 + 媒体区，与 `src/client/CodexImageToolView.tsx` 一字不差的
 * 骨架（`.dsh-codex-image-tool` 那一族）。同一个对话里两张卡片是**同一种东西**：
 * 一条发丝线、8px 圆角、13px 标题、8px 状态点。差别只在媒体区——那边是图片格，
 * 这边是 16:9 的视频台。
 *
 * ## 三个阶段都要画
 *
 * `tool.call.toolview` 交来的 `block` 是阶段相关的：
 * - `phase: 'preparing'` —— 参数还在流式生成，结果无从谈起；
 * - `phase: 'start'` —— 参数完整，上游还在生成（**进行中**，视频台空着）；
 * - `'kind' in block` —— 已结算，`isError` 决定成功还是失败。
 *
 * 判断写法与生图卡片同款（`'kind' in block`），因为要面对的正是同一批阶段形状。
 *
 * ## 数据只来自 meta
 *
 * 视频路径在 `ToolResultNode.meta`（宿主写的 `output.presentationMeta`）里。工具的
 * 结构化 `value` 不随会话日志持久化，所以这里**不读 `value`**，也不读结果正文
 * 里的自然语言——读不到 meta 就画占位块，卡片照常显示标题与状态。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/MinimaxVideoToolView
 */
import { type ReactNode } from 'react';
import type { ContentBlock } from '@deepseek-ai/dsh-client-connection/client';
import { type MinimaxCodeLocaleKey } from './locales.ts';
import { type ReadVideoBytes } from './video-contract.ts';
/**
 * 本卡片真正读到的 props。
 *
 * 不写 `PropsRuntime<'tool.call.toolview'>`：那个 owner 面由 ui-tool 合并，写宽一点
 * 就把本插件的一个编辑器面变成对另一个包的编译期依赖。这里只声明真正用到的字段，
 * 同时让这份视图在任何场合（jsdom 测试、故事预览）都能直接渲染。
 */
export interface MinimaxVideoToolViewProps {
    /** 当前阶段的操作块。 */
    readonly block: MinimaxVideoBlock;
    /** 会话工作区根；宿主不认识这个会话时缺省。 */
    readonly cwd?: string | undefined;
    /** 打开一个文件（会进右侧栏预览）。 */
    readonly openFile?: ((path: string, options?: {
        line?: number;
    }) => void) | undefined;
    /** 取视频字节的通道；缺席时视频台退回占位块。 */
    readonly readVideo?: ReadVideoBytes | undefined;
    /** 会话 id，与 `readVideo` 一起用；缺席时同样退回占位块。 */
    readonly sessionId?: string | undefined;
    /** 命名空间化的翻译；缺席时用本文件的中文字典兜底（jsdom 里没有 locale 服务）。 */
    readonly t?: ((key: MinimaxCodeLocaleKey) => string) | undefined;
    /** 兼容槽位交来的其余座位（`loadImage`、`useDisclosure` …），本视图不读。 */
    readonly [key: string]: unknown;
}
/** 三个阶段的最小公共形状。 */
export interface MinimaxVideoBlock {
    /** 已结算的判别值；没有它就是在准备/进行中。 */
    readonly kind?: string;
    /** 已结算时：这次调用是否失败。 */
    readonly isError?: boolean;
    /** 结算结果的内容块；本视图只从中取一行文字摘要。 */
    readonly content?: readonly ContentBlock[];
    /** 参数已完整时的 JSON 文本。 */
    readonly argsRaw?: string;
    /** 参数视图：流式阶段给到目前已到的前缀。 */
    readonly args?: {
        /** 读一个字符串参数。 @param key - 参数名。 @returns 当前文本。 */
        readonly text?: (key: string) => unknown;
    };
    /** 已结算时的结构化事实。 */
    readonly meta?: unknown;
}
/**
 * 一张视频工具卡片。
 * @param props - 阶段块、工作区根、打开/取字节通道与文案。
 * @returns 卡片。
 */
export declare function MinimaxVideoToolView(props: MinimaxVideoToolViewProps): React.JSX.Element;
/** 供槽位注册处收窄的组件类型别名。 */
export type MinimaxVideoToolViewComponent = (props: MinimaxVideoToolViewProps) => ReactNode;
//# sourceMappingURL=MinimaxVideoToolView.d.ts.map