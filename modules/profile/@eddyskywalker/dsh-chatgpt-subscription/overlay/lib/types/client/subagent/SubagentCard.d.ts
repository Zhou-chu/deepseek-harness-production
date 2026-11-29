/**
 * 「子智能体」设置卡片：运行限制 + 模型选择（全局默认 + 按主代理模型覆盖）。
 *
 * 1:1 还原 DSH 官方 `@deepseek-ai/dsh-client-ui-settings-subagent` 的 DOM 层次与样式：
 * - 运行限制：双列响应式网格，标题旁带 `?` 帮助按钮（展开显示深度说明表格），全宽数字输入框；
 * - 模型选择：官方胶囊开关、主代理模型切换栏、以及带滚动条（max-height: 280px）和提供方分隔线的子智能体模型勾选框；
 * - 保存栏：左对齐保存按钮，卸载页面时自动丢弃未保存草稿。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/subagent/SubagentCard
 */
import { type ReactNode } from 'react';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { type SubagentSettingsInjected } from './subagent-card-controller.ts';
import { NS_SUBAGENT } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface SlotMap {
        'plugins.item': {
            kind: 'list';
            scope: 'root';
            owner: {
                readonly view: 'summary' | 'page';
                readonly form?: unknown;
            };
        };
    }
}
/** 卡片 props：框架座位 + 本卡命名空间的 t + 注入的状态与动作。 */
export type SubagentCardProps = PropsRuntime<'plugins.item'> & PropsLocale<typeof NS_SUBAGENT> & InjectFace<SubagentSettingsInjected>;
/**
 * 渲染子智能体设置。
 * @param props - 框架座位、t，以及注入的快照与动作。
 * @returns summary 时是一句简介，page 时是整张表单。
 */
export declare function SubagentCard(props: SubagentCardProps): ReactNode;
//# sourceMappingURL=SubagentCard.d.ts.map