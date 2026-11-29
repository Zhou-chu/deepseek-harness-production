/**
 * Kimi Code 账号卡片里的额度区。
 *
 * 这张卡与其余线路的账号卡是同一张壳（别名、徽标、操作按钮都在 `AccountPoolSection` 里），
 * 换掉的只是额度那一块：档位名用 Georgia 字标，右侧压一条五线谱，音符按档位换成对应的插图。
 *
 * 只有一条进度条，按 Kimi 自己的额度结构折算：7 天额度是 5 个 5 小时额度，月额度是 25 个，
 * 所以「近 5 小时用掉多少」折进大窗口之后是 `5小时% ÷ 5`（月额度则 ÷ 25）。条子上蓝色那一截
 * 就是这段最近的消耗，深色那一截是除此之外的已用，底槽是剩下的。
 *
 * 大窗口的取法：有月额度就用月额度，否则用 7 天；只有 5 小时一条线的账号就直接以它为准。
 * 接口给的是「已用比例」，各窗口各自算各自的，不能相加。
 */
import React from 'react';
import type { PoolAccountQuotaDto } from '../../shared/account-pool-contracts.ts';
import type { KimiCodeDict } from './locales.ts';
export interface KimiQuotaCardProps {
    /** 这个账号自己最近一次的额度快照；从未读过时没有。 */
    quota?: PoolAccountQuotaDto;
    /** 服务端给的档位名（Adagio … Vivace），决定字标与五线谱。 */
    planName?: string | null;
    /** Unix 毫秒：这个账号最后一次真的发过请求。 */
    lastUsedAt?: number;
    /** Unix 毫秒：这个账号的令牌到期时间。 */
    expiresAt?: number;
    /** 渲染时刻，用来算「N 分钟前更新」。 */
    now: number;
    labels: KimiCodeDict;
}
export declare function KimiQuotaCard(props: KimiQuotaCardProps): React.ReactElement;
//# sourceMappingURL=KimiQuotaCard.d.ts.map