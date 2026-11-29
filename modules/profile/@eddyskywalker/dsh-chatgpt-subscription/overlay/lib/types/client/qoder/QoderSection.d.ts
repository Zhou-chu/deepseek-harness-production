/**
 * Qoder（订阅）设置卡片。
 *
 * 纯渲染：状态、副作用与请求都在 'useQoderSection.ts'，两者之间只通过一个具名结构
 * 交接（GLM / Step Code 同款分工）。
 *
 * 本文件没有新建任何 UI 组件：进入入口（hub 卡片）在 hub/providers.tsx，账号池与它的
 * 配额条在 AccountPoolSection，模型勾选在 ModelChecklist，上下文窗口在
 * ContextWindowEditor，输入框胶囊在 QoderComposerQuota.tsx。
 *
 * 两条它自己负责的渲染规则：
 *
 *   1. **能力只画契约里的字段**：图片输入、思考档位、上下文窗口、输出预算全部来自
 *      DTO 字段（`supportsImages` / `reasoningEfforts` / `contextWindow` /
 *      `defaultMaxTokens`），客户端不按模型名推断任何一项；同一事实只呈现一次；
 *   2. **额度画绝对量，缓存画 token 维度**：额度是三只桶的总量/已用/剩余（上游自述的
 *      单位），缺桶不画；缓存只有读入/写入/样本，没数据就是占位符；单价未公开，
 *      整页不出现任何金额。
 *
 * 版面纪律（全卡适用）：**每个分组标题下最多留一行说明**，其余原句收进 .dshq-details
 * 折叠区（moreNotes 辅助函数），阅读顺序因此固定为「标题 → 一句话 → 控件 → 折叠的补充
 * 说明」。
 */
import React from 'react';
import { type QoderModelOption } from '../../shared/qoder-contracts.ts';
import { zh } from './locales.ts';
import { type QoderSectionProps } from './useQoderSection.ts';
/**
 * 一行模型的能力摘要：`1M · text+image · 档位 low/high/max · 输出 131k`。
 *
 * 全部取自契约字段（窗口、`supportsImages`、`reasoningEfforts`、
 * `defaultMaxTokens`），客户端不按模型名推断任何一项。与 OpenDesign 卡同一写法：
 * 数据一行，散文进折叠区。
 */
export declare function qoderModelRowHint(model: QoderModelOption, t?: typeof zh): string;
export declare function QoderSection({ onModelChange }?: QoderSectionProps): React.JSX.Element;
//# sourceMappingURL=QoderSection.d.ts.map