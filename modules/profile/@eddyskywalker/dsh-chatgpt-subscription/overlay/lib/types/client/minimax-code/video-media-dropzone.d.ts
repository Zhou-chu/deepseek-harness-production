/**
 * 参考媒体的**输入区**：浏览、拖拽、粘贴三个入口共用一个落脚点。
 *
 * ## 为什么是一个自建组件而不是三个输入框
 *
 * 参数面板里四类参考媒体（首帧、末帧、参考图/视频/音频）此前是四排纯文本框，
 * 用户要自己去资源管理器里复制路径。现在每一类都变成一块「媒体块」：一条条已收下
 * 的路径显示成可移除的标签，右上角是「浏览…」，整块可以拖入文件，也可以直接
 * 粘贴路径或链接。
 *
 * ## 「浏览」为什么用 `<input type="file">`
 *
 * 桌面端没有向网页暴露「选文件」的原生对话框 IPC（只有目录选择器）。而浏览器
 * 自带的 `<input type="file">` 在桌面端同样能拿到文件对象——本机路径由宿主桥
 * `__DSH_HOST_PATHS__.pathFor` 还原。网页端拿不到路径时如实提示，而不是让用户
 * 以为已经加上了。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/video-media-dropzone
 */
import type { WorkspaceLister } from './video-workspace.ts';
import type { MinimaxCodeLocaleKey } from './locales.ts';
/** 翻译座位（与 VideoFormDialog 同一形状）。 */
type Translate = (key: MinimaxCodeLocaleKey, params?: Record<string, string | number>) => string;
/** 媒体块的入参。 */
export interface MediaDropZoneProps {
    /** 区块标题。 */
    readonly label: string;
    /** 已收下的路径，按顺序。 */
    readonly paths: readonly string[];
    /** 路径整组变化（拖入、粘贴、浏览、移除都走这里）。 */
    readonly onChange: (paths: readonly string[]) => void;
    /** 浏览按钮接受的类型，如 `image/*`。 */
    readonly accept: string;
    /** 输入元素的 id，用于标签关联。 */
    readonly id: string;
    /** 翻译。 */
    readonly t: Translate;
    /** 额外的一行说明（可选）。 */
    readonly hint?: string;
    /** 是否允许多选；首帧/末帧只有一格，所以那里传 false。 */
    readonly multiple?: boolean;
    /**
     * 列出某个工作区目录的子项，供 `@` 补全。
     *
     * 缺席（宿主没装 remote、或还没挂载）时就只是没有候选列表：输入照样能填路径。
     */
    readonly listWorkspace?: WorkspaceLister | undefined;
}
/**
 * 一块媒体输入：已收下的条目 + 浏览按钮 + 拖拽与粘贴。
 *
 * @param props - 标题、当前路径、变更回调、接受的类型。
 * @returns 媒体块。
 */
export declare function MediaDropZone({ label, paths, onChange, accept, id, t, hint, multiple, listWorkspace, }: MediaDropZoneProps): React.JSX.Element;
export {};
//# sourceMappingURL=video-media-dropzone.d.ts.map