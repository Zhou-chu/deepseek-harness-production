/**
 * `/video` 的参数面板：写一句描述，选好参数，再把它填进输入框。
 *
 * ## 形态：没有遮罩的浮层，而不是遮住整页的对话框
 *
 * 这里曾经盖一层半透明遮罩，整页随之变灰——用户看着像被弹窗劫持了。视频生成
 * 只是「给下一条消息配参数」，它不该把整个对话压暗。所以现在只有一块带阴影的
 * 浮层：点面板外仍然关闭（有边界检查），Escape 仍然关闭，但没有遮罩、没有
 * 背景变灰，对话内容照常可读。
 *
 * ## 布局：从「一排排表单」改成「先说画面，再说参数」
 *
 * 原先是 9 个同权重的字段竖着排下来，用户第一眼看到的是「模型 / 时长 / 分辨率」
 * 这些次要决定。现在分成三段，按用户真正的思考顺序：
 *
 * 1. **描述**——面板里最大的一块，也是唯一必填的东西；
 * 2. **档位胶囊 + 一行参数**——常见组合一键就能定，细调折叠在「更多参数」里；
 * 3. **参考媒体**——四类媒体块，支持浏览、拖拽、粘贴。
 *
 * ## 关键行为：它**不发送**，只把参数写进输入框
 *
 * 视频参数有联动规则（给了首帧→比例被强制改成 `adaptive`；纯文本→`adaptive`
 * 不可选），如果直接发起生成，用户永远看不到自己填的东西被改成了什么。所以这里
 * 只调用 `onSubmit`，把 {@link buildVideoDraftText} 拼出来的那段话放进输入框。
 *
 * ## 弹窗怎么落地
 *
 * 宿主有 `@deepseek-ai/dsh-client-ui-primitives` 的 `Modal`，但**本插件不依赖那个
 * 包的运行时**（`progress-updates/markdown-lite.tsx:6` 记录了这个决定），所以这里
 * 自己 portal 到 `document.body`：无遮罩浮层 + `role="dialog"` + Escape 关闭 +
 * 点浮层外关闭。portal 到 body 是必须的——输入框所在的那片容器有 `overflow`，
 * 就地渲染会被裁掉。
 *
 * ## 键盘可达性
 *
 * 浮层带 `tabIndex={-1}` 并在打开时聚焦，Tab 因此从面板内部开始按 DOM 顺序走遍
 * 每个字段；Escape 关闭（`keydown` 捕获阶段处理，输入框里的 Escape 也生效）；
 * 关闭后焦点还给打开它的元素。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/video-form-dialog
 */
import { type VideoDefaults } from './video-form-rules.ts';
import type { WorkspaceLister } from './video-workspace.ts';
import type { MinimaxCodeLocaleKey } from './locales.ts';
export { defaultPreset, videoPresets, type VideoPreset } from './video-presets.ts';
/** 翻译函数的座位：参数化的键允许带模板参数。 */
export type Translate = (key: MinimaxCodeLocaleKey, params?: Record<string, string | number>) => string;
/** 弹窗的全部入参。 */
export interface VideoFormDialogProps {
    /** 是否显示。 */
    readonly open: boolean;
    /** 关闭（Escape、点浮层外、取消按钮都走这里）。 */
    readonly onClose: () => void;
    /**
     * 提交：把拼好的那段话交给调用方。
     *
     * **返回 false 表示没有填进去**（这个会话没有输入框），弹窗据此显示一句错误而
     * 不是假装成功。
     */
    readonly onSubmit: (text: string) => boolean;
    /** 初始值：设置页里的默认参数。 */
    readonly defaults?: VideoDefaults;
    /**
     * 打开时输入框里已有的文字。
     *
     * 有的话直接当成画面描述带进来——用户常常先写了一句话才想起要用面板，把那段
     * 话再抄一遍是最没必要的一次劳动。
     */
    readonly seedPrompt?: string;
    /**
     * 列出工作区目录，供媒体块的 `@` 补全。
     *
     * 缺席时媒体块退化为「拖拽 / 粘贴 / 手填路径」，不报错。
     */
    readonly listWorkspace?: WorkspaceLister | undefined;
    /** 翻译函数。 */
    readonly t: Translate;
}
/**
 * 参数面板。
 *
 * 受控到组件内部：`/video` 只负责开与关，表单状态活在这里，关闭即丢弃——一次
 * 生成填一次参数，没有「上次填到一半」的语义要维护。
 */
export declare function VideoFormDialog({ open, onClose, onSubmit, defaults, seedPrompt, listWorkspace, t, }: VideoFormDialogProps): React.JSX.Element | null;
//# sourceMappingURL=VideoFormDialog.d.ts.map