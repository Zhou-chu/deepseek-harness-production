/**
 * 工作区目录列表：给媒体块里的 `@` 补全用。
 *
 * ## 为什么这里能列目录
 *
 * 宿主的 `remote.workspaceFiles` 除了 `readBytes` 还有一个 `list(sessionId, path, signal)`
 * （`api/workspace-files/src/index.ts:304`，生成的客户端声明在
 * `lib/typert.remote-client.d.ts:15`），返回该目录的直接子项与**工作区相对路径**。
 * 那正是对话框里 `@` 引用文件时用的那套坐标，所以拿去补全不用做任何换算。
 *
 * 与取字节一样，这个服务按需解析、**可选**：宿主没装、或 remote 尚未挂载时返回
 * `undefined`，媒体块会退化成「只能手填路径」，而不是报错。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/video-workspace
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
/** 目录里的一项（`WorkspaceDirectoryEntry` 的窄化副本）。 */
export interface WorkspaceEntry {
    /** 文件名或目录名。 */
    readonly name: string;
    /** 相对工作区根的路径；拼在已列出的目录后面。 */
    readonly path: string;
    /** 是否目录；目录在补全里带一个尾斜杠，便于继续下钻。 */
    readonly directory: boolean;
}
/** 列一个目录的直接子项；路径相对工作区根，空串是工作区根。 */
export type WorkspaceLister = (path: string) => Promise<readonly WorkspaceEntry[]>;
/**
 * 为一条会话准备目录列表器。
 *
 * 返回的列表器**不抛异常**：远端失败、服务缺席、目录不存在都收敛成空数组——补全
 * 少几行是可接受的，让一次按键变成一条控制台异常不是。
 *
 * @param ctx - 浏览器根上下文。
 * @param sessionId - 决定工作区根的会话 id。
 * @returns 列表器；宿主没有这个能力时为 undefined。
 */
export declare function workspaceListerFor(ctx: ClientContext, sessionId: string): WorkspaceLister | undefined;
/** 在一条已命中的路径后面拼一个子项，处理根目录那一档。 */
export declare function joinWorkspacePath(base: string, name: string): string;
//# sourceMappingURL=video-workspace.d.ts.map