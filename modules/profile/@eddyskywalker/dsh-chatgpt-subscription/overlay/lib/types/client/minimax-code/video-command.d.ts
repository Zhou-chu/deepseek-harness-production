/**
 * `/video` 命令：一个入口，直接打开参数面板。
 *
 * ## 形态：action，而不是 popupSelect
 *
 * 这里曾经是两级——popupSelect 列几条预设档，选中后把一段模板写进输入框，
 * 「自定义…」那一行才打开面板。两个问题：
 *
 * 1. **模板会占用输入框**。用户点了「H3 · 4 秒 · 768P」，输入框里立刻出现一整段
 *    `用 minimax_generate_video 生成视频：prompt=（在这里写画面描述）…`，他还得
 *    回到那段话里找哪一处该改。命令的职责是**帮他配参数**，不是替他起草消息。
 * 2. **档位在面板里本来就有**。面板顶部现在就是一排档位胶囊，先弹一次列表等于
 *    让同一件事发生两遍。
 *
 * 所以现在只有一个动作：打开面板。面板自己负责档位、参数与描述，用户点「填入
 * 输入框」之后才产生文本——而且那段文本是把描述与参数压成一条请求的**成品**，
 * 不是留了占位符的模板。
 *
 * ## 为什么不是「/video 后面直接写描述」
 *
 * 宿主的命令解析只在**裸命令**时把一行交给客户端贡献：`/video 描述…` 这一行
 * 已经带了参数，`ui-commands` 会把它当成普通消息（`service.ts` 的
 * `matchEnter`：`if (!bare) return undefined`）。所以「像 skill 一样接续输入」
 * 在这个宿主版本里做不到；面板把这件事补上：**输入框里已有的文字会被当成画面
 * 描述带进来**，效果接近「先写一句话，再叫面板」。
 *
 * ## `available` 怎么判「这条会话在 minimax-code 上」
 *
 * `ClientSessionContext` 只有 `sessionId`，没有 provider。路由要从 `ctx.sessions`
 * 上按 id 取投影。**任何一步拿不到就返回 false，绝不抛错**：`available` 在每次
 * 打开斜杠菜单时都会被调用，它抛一次就会让整个菜单塌掉。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/video-command
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { CommandContribution } from './commands-contract.ts';
import { type VideoDefaults } from './video-form-rules.ts';
import { type MinimaxCodeLocaleKey } from './locales.ts';
/** 本线路的 provider id（宿主 `PROVIDER_ID` 的同值副本）。 */
export declare const MINIMAX_CODE_PROVIDER = "minimax-code";
/** 本模块登记的命令名。 */
export declare const VIDEO_COMMAND_NAME = "video";
/** 翻译函数座位。 */
export type VideoCommandTranslate = (key: MinimaxCodeLocaleKey, params?: Record<string, string | number>) => string;
/** 一条会话路由。 */
export interface SessionRoute {
    readonly provider: string;
    readonly model: string;
}
/**
 * 这条会话的模型路由，读不到就是 undefined。
 *
 * 路径与宿主 `submissionState` 一致：投影 → `next` 优先、`lastUsed` 兜底 →
 * provider。**全程可选链**：投影没注册、快照是 undefined、字段缺失，都在这里
 * 变成 undefined，而不是一次异常。
 *
 * @param ctx - 浏览器根上下文（或注入了 `sessions` 的 scope）。
 * @param sessionId - 会话 id。
 * @returns 形如 `{ provider, model }` 的路由，或 undefined。
 */
export declare function sessionRouteOf(ctx: ClientContext, sessionId: string): SessionRoute | undefined;
/**
 * 去掉输入框文字开头那一截命令 token。
 *
 * 从菜单里点命令时，token 由宿主消费，输入框里通常已经干净；但用户也可能是
 * 先把 `/video` 打出来、再从菜单里点一次，此时草稿里还留着那个 token。把
 * `/video` 当成画面描述带进面板显然不对，所以在这里剥掉**开头任意一截**命令
 * token——只剥开头，正文里的斜杠是用户自己的内容。
 *
 * @param draft - 输入框里的文字。
 * @returns 去掉前导命令 token 与首尾空白后的文字。
 */
export declare function stripLeadingCommandToken(draft: string): string;
/**
 * 这条会话输入框里**已经有的文字**。
 *
 * 走宿主的 `SessionInput.state`（`ui-conversation/src/client/contract/input.ts`
 * 的 `InputState.draft`）：那是编辑器内容的投影，不是一次发送。读不到就返回空串
 * ——面板会以空描述打开，而不是报错。
 *
 * @param ctx - 浏览器根上下文。
 * @param sessionId - 目标会话。
 * @returns 输入框里的文字。
 */
export declare function composerDraftOf(ctx: ClientContext, sessionId: string): string;
/**
 * 把一段文本写进该会话的输入框。
 *
 * 走宿主的 `SessionInput.setDraft`，不是 `prompt`：后者会绕过输入框直接把一条
 * 用户消息发出去，用户就看不见自己填了什么。
 *
 * @param ctx - 浏览器根上下文。
 * @param sessionId - 目标会话。
 * @param text - 要填入的文本。
 * @returns 是否真的填进去了。
 */
export declare function fillComposer(ctx: ClientContext, sessionId: string, text: string): boolean;
/** `/video` 命令需要外部给的东西。 */
export interface VideoCommandOptions {
    /** 打开参数面板。 */
    readonly openForm: (sessionId: string, defaults: VideoDefaults) => void;
    /** 设置页里的默认参数。每次打开时现取。 */
    readonly defaults?: () => VideoDefaults;
    /** 翻译；缺省走本线路的中文兜底。 */
    readonly translate?: VideoCommandTranslate;
}
/** 兜底翻译：只在没有 locale 服务时用到（测试、以及菜单渲染早于字典注册）。 */
export declare function fallbackTranslate(key: MinimaxCodeLocaleKey, params?: Record<string, string | number>): string;
/**
 * 构造 `/video` 的 `CommandContribution`。
 *
 * 注册在插件的 `ctx.inject(['commandUi'], scope => …)` 里，与宿主
 * `ui-message-feedback` 的 `/feedback` 装饰同一种接线方式。
 *
 * @param ctx - 浏览器根上下文。
 * @param options - 打开面板的通道。
 * @returns 一份可直接交给 `commandUi.register` 的贡献。
 */
export declare function createVideoCommand(ctx: ClientContext, options: VideoCommandOptions): CommandContribution;
//# sourceMappingURL=video-command.d.ts.map