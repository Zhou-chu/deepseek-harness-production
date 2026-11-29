/**
 * 「/video 命令 + 参数面板」的挂载点，由 `src/client/index.tsx` 调用。
 *
 * 挂两样东西：
 *
 * 1. **面板的渲染座位**：一个客户端容器，portal 到 `document.body`。它不挂在任何
 *    会话槽位上——面板是**全局**的，而 `/video` 命令的回调在一段没有 React 树的
 *    代码里；把两者连起来的是这个容器持有的 `open` 状态加一个模块级句柄。
 * 2. **命令本体**：`createVideoCommand` 产出的 action 贡献，注册到
 *    `ctx.commandUi`，与宿主 `ui-message-feedback` 的 `/feedback` 装饰同一形状。
 *
 * ## 为什么命令回调要经过一个句柄
 *
 * 命令的回调是普通函数，不是 React 组件，拿不到 setState。所以容器把自己的
 * `openForm` 登记到一个模块级的可变引用上，命令回调通过它打开面板。容器卸载时
 * 把这个引用清掉（只清自己那一个），回调因此永远调不到一个已卸载的组件。
 *
 * ## 打开面板时顺手读一次输入框
 *
 * 用户常常先写了一句话才想起要用面板。命令回调在这里取一次
 * {@link composerDraftOf}，交给面板当初始的「画面描述」——省掉一次抄写。读不到
 * 就是空串，面板照常以空白打开。
 *
 * ## 注册失败了怎么办
 *
 * 与家族其它模块一致：吞掉、不抛。web shell 在插件 apply 抛错时整页启动失败，
 * 一个外部插件不能因为「宿主这一版没有 commandUi」就把 GUI 带下水。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/video-command-host
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type VideoDefaults } from './video-form-rules.ts';
/**
 * 打开参数面板。
 *
 * 没有容器挂着时什么也不做——插件被禁用、或页面还没挂载时调到这里，静默即可；
 * 抛错只会让一次斜杠菜单点击变成控制台里的一条异常。
 *
 * @param sessionId - 会话 id。
 * @param defaults - 表单起手值。
 */
export declare function openVideoForm(sessionId: string, defaults: VideoDefaults): void;
/**
 * 构造面板容器。
 *
 * 常驻挂载、`open` 为 false 时渲染出 null，而不是按需创建：请求来自命令回调，
 * 那时组件树已经渲染完了，没有第二次渲染去创建它。
 *
 * @param ctx - 浏览器根上下文；提交时用它把文本写进对应会话的输入框。
 * @returns 一个不需要 props 的组件。
 */
export declare function createVideoCommandHost(ctx: ClientContext): () => React.JSX.Element | null;
/**
 * 把 `/video` 命令挂到宿主的命令服务上。
 *
 * 与宿主 `ui-message-feedback` 的 `/feedback` 装饰同一种接线方式：若 `commandUi`
 * 已经在位（或当前是无 `inject` 能力的测试替身），就地注册；若 `commandUi` 晚于
 * 本插件激活，则经 `ctx.inject(['commandUi'], scope => …)` 在它上线时补注册。
 *
 * 注册失败只吞掉：宿主这一版可能没有 `commandUi`（它由 `ui-commands` 提供），一个
 * 可选依赖缺席不该让整个插件 apply 失败。
 *
 * @param ctx - 浏览器根上下文。
 * @returns 卸载函数；服务缺席时是一个空操作。
 */
export declare function installVideoCommand(ctx: ClientContext): () => void;
//# sourceMappingURL=video-command-host.d.ts.map