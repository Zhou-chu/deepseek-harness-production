/**
 * 「子智能体」设置卡的客户端入口：注册进插件页的 plugins.item 槽位。
 *
 * ## 为什么既设 priority: -10 又包一层 entries('plugins.item') 去重
 *
 * 1. `entriesOfSlot('plugins.item')`（渲染器实际绘制组件时用的投影）会按同一 `id`
 *    选 `priority` 最小的那一条，因此 `priority: -10` 让本卡覆盖宿主自带的 `priority: 0`。
 * 2. 但 `ui-plugin-manager` 的 `configLedgerSource` 在生成「内置插件配置」卡片列表时，
 *    调用的是未做 cell 去重的原始账本 `ctx.slots.entries('plugins.item')`！如果账本里
 *    同时存在两条 `id: 'subagent'`，列表页就会画出两张「子智能体」入口卡片。
 * 3. 因此这里在槽位服务实例（或其原型）上对 `entries('plugins.item')` 做一层幂等去重包装：
 *    当同一个 `id` 有多条注册时，只保留赢下该 cell 的第一条（由于 `rec.entries` 已按
 *    `priority` 升序排好，第一条就是 `priority` 最低的胜出者），并在本插件卸载时原样还原。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/subagent
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
/** 本卡在插件页里的槽位 id；与宿主同名，这是遮蔽的前提。 */
export declare const SUBAGENT_SLOT_ID = "subagent";
/** 在 plugins.item 里的排序位。 */
export declare const SUBAGENT_SLOT_ORDER = 10;
/** 遮蔽宿主同 id 卡片的优先级（list 槽位：同一 cell 上最低的那条渲染）。 */
export declare const SUBAGENT_SLOT_PRIORITY = -10;
/**
 * 把本卡注册进插件页。
 */
export declare function installSubagentSettingsCard(ctx: ClientContext): () => void;
//# sourceMappingURL=index.d.ts.map