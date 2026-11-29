/**
 * 设置页里的两个视频分区：**默认参数**与**生成历史**。
 *
 * 视觉语言逐条照抄 `MinimaxCodeSection.tsx` 的既有分区（`.dsha-group` /
 * `.dsha-grouphead` / `.dsha-row` / `.dsha-muted` / `.dsha-btn`），不新增任何
 * 颜色、字号刻度或字重。
 *
 * ## 一次加载只用一个加载态
 *
 * 历史是**列表**，所以它的加载态是骨架（`.dshm-video-skeleton` 三条灰条）；
 * 默认参数不是列表，它直接从 localStorage 同步读出来，根本没有加载态。这条是
 * `dsh-client-ui-ux` 的硬约束：列表用骨架、其他用裸 spinner，且**不写 loading 文案**。
 *
 * ## 破坏性操作保留数据
 *
 * 读历史失败时**不清空已经拿到的行**：上一次成功的列表留在屏幕上，只在上方加一句
 * 提示（`videoHistoryUnavailable`）。清空会让一次网络抖动看起来像「历史被删了」。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/minimax-code/VideoSettingsSections
 */
import { type VideoDefaults } from './video-form-rules.ts';
import type { MinimaxCodeLocaleKey } from './locales.ts';
/** 翻译函数座位。 */
export type SectionTranslate = (key: MinimaxCodeLocaleKey, params?: Record<string, string | number>) => string;
/** 宿主 `GET /minimax-code/api/video-history` 的载荷。 */
export interface VideoHistoryDto {
    readonly entries: readonly VideoHistoryEntryDto[];
    readonly storagePath: string;
    readonly encryptedAtRest: boolean;
}
/** 一行生成记录。 */
export interface VideoHistoryEntryDto {
    readonly createdAtMs: number;
    readonly model: string;
    readonly ratio?: string;
    readonly durationSeconds?: number;
    readonly videoPath: string;
    readonly bytes: number;
    readonly taskId: string;
}
/**
 * 校验一份历史载荷。
 *
 * 宿主那一半可能比浏览器这一半旧（同样的「两半不同版本」问题 `line-api.ts` 开头
 * 那一大段注释在讲），所以每一行都逐字段过一遍，坏行**丢掉**而不是让整个列表渲染成
 * 一堆 `undefined`。
 *
 * @param value - 路由的 `value`。
 * @returns 规范化后的载荷。
 */
export declare function parseVideoHistoryDto(value: unknown): VideoHistoryDto;
/**
 * 生成历史分区。
 *
 * 数据只来自宿主路由：浏览器侧没有任何事件能知道「刚刚生成了一段视频」——那次调用发
 * 生在宿主的工具执行里。所以这份列表是**主动去读**的，第一次挂载读一次，用户可以
 * 手动刷新。
 */
export declare function VideoHistorySection({ t }: {
    readonly t: SectionTranslate;
}): React.JSX.Element;
/**
 * 默认参数分区。
 *
 * 改动立即写回，不设保存按钮：这四项都只是 `/video` 表单的起手值，没有「暂存」与
 * 「已生效」的区别要表达；一个保存按钮反而会让用户以为不点就不生效。
 */
export declare function VideoDefaultsSection({ t, initial, onSave }: {
    readonly t: SectionTranslate;
    readonly initial: VideoDefaults;
    readonly onSave: (next: VideoDefaults) => boolean;
}): React.JSX.Element;
//# sourceMappingURL=VideoSettingsSections.d.ts.map