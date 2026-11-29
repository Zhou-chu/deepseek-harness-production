export declare const STYLE_ID = "dsh-qoder-settings-style";
/**
 * Qoder（订阅）卡片独有的样式。
 *
 * 共享样式一律不重复声明：模型清单（.dsh-mcl-*）由 common/model-checklist-styles.ts
 * 负责，账号卡与其配额条（.dsha-account-*）由 common/styles.ts 负责，基础控件
 * （.dsha-page / .dsha-group / .dsha-row / 计量条 .dsha-meter-* 等）由兄弟线路的安装器
 * 负责；本卡直接用它们，不在这里再写一遍。
 *
 * 本文件只声明别处没有的三样：登录流程块（临时内容）、兜底入口行与 PAT 粘贴面板、
 * 等宽文本与额度桶列表。
 *
 * 前缀统一 .dshq-（Qoder），不与任何兄弟线路的选择器相撞。
 */
export declare function installQoderStyles(): void;
//# sourceMappingURL=styles.d.ts.map