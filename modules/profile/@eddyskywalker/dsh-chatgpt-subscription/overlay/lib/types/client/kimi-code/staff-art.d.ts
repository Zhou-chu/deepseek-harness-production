/**
 * Kimi 定价页各档位五线谱上的音符插图。
 *
 * 一条 path 就是一笔：符头、符干、符杠、谱号、`rit.` 之类全是独立路径，所以入场动画可以一条一条
 * 错开。数值是 Kimi 站点上原样取下来的 `d`，`opacity` 是那一笔的 `fill-opacity`（`.03` 是几乎
 * 看不见的小节线，用来撑住右侧留白）。
 *
 * 档位按速度术语递增：Adagio → Andante → Moderato → Allegretto → Allegro → Vivace，
 * 音符也随之从稀疏的四分音符走到带 `sf` 力度记号的连音群。
 */
export interface StaffStroke {
    d: string;
    opacity?: string;
}
export type StaffArtKey = 'trial' | 'basic' | 'intermediate' | 'advanced' | 'standard';
/** 档位名（小写）到插图的映射；认不出来的档位按 Allegretto 那一档画。 */
export declare const TIER_ART: Record<string, StaffArtKey>;
export declare const STAFF_ART: Record<StaffArtKey, StaffStroke[]>;
//# sourceMappingURL=staff-art.d.ts.map