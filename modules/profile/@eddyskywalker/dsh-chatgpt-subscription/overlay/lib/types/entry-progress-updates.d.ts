/**
 * 「进展更新」的宿主入口 —— 本包的**第二个组件**（loader 行）。
 *
 * 这个包原先只有一行：`src/index.ts` 一个 `apply` 同时挂着十三条订阅线路、共享
 * 内核和若干与线路无关的子系统，管理页因此只显示「包含的组件 共1个」。进展更新
 * 是其中最独立的一块：它是一个**不结束回合**的 `progress_update` 工具、一段系统
 * 提示词引导、一个只读取数的 HTTP 路由，跟任何线路、任何号池都没有关系。把它单独
 * 成一行，用户可以在插件管理页里只关它，而宿主这边真的什么都不挂。
 *
 * ## 设置字段留在核心行
 *
 * 三个 `volatile` 字段仍声明在核心入口（`src/index.ts` 的 `Config`），由核心通过
 * 本模块导出的 {@link attachProgressSettings} 递交进来。理由不是偷懒：profile 的
 * patch 层是按 id 定位、**替换整行 config** 的，而用户的 profile 早就在核心行的
 * config 里写了 `progressUpdates: true`——字段若搬来这一行，那条 patch 就会把这行
 * 的配置整体换成空对象，schema 默认值填回 false，于是「设置里显示打开、实际是关的」
 * 同时成立。设置卡片也仍然按「哪个条目有 `progressUpdates` 这个键」定位写入目标，
 * 所以字段留在核心行，卡片与实现才对得上。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/progress-updates
 */
import type { Context } from '@deepseek-ai/cordis';
import { type ProgressUpdatesSettings } from './host/progress-updates/index.ts';
/** Loader 行名；patch 里的行 id 另由 bundle 决定。 */
export declare const name = "dsh-chatgpt-subscription-progress-updates";
/**
 * 这一行不为任何服务等待。
 *
 * `installProgressUpdates` 逐个用 `ctx.get()` 探可选服务（tools、systemPrompt、
 * sessions、sessionProjections、webServer），缺哪个就退化成更弱的实现；把它们的
 * 名字写进 `inject` 反而会让没装 agent-loop 的宿主整行挂不上——那是这一行原本的
 * 独立性所要避免的事。
 */
export declare const inject: string[];
/**
 * 由核心入口在挂载时调用，把它的 `volatile` 设置读面交给这一行。
 *
 * 幂等：重复递交以最后一次为准（核心重挂时设置引用会换一份新的）。
 * @param read - 每次调用都重读活引用，返回当前的开关、阈值与语言。
 */
export declare function attachProgressSettings(read: () => ProgressUpdatesSettings): void;
export declare function apply(ctx: Context): Promise<void>;
//# sourceMappingURL=entry-progress-updates.d.ts.map