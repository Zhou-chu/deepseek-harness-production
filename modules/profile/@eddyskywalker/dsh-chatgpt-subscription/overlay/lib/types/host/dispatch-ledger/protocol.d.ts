/**
 * Mandate v2 的**完整协议正文**。
 *
 * ## 为什么协议正文住在工具结果里，而不是 preset 里
 *
 * 协议正文有 4KB 上下，而 dispatch preset 的 persona prefix 已经占掉
 * 17401 字符（预算 18500）。把协议塞进 persona 会直接破预算；塞进工具描述
 * 会让工具声明面随会话变化。
 *
 * 所以：**协议正文只出现在 `dispatch_ledger {action:"self"}` 的返回体尾部**，
 * 工具描述保持静态且短（≤240 字符），preset 里只留一行短引导。模型读到的
 * 工具结果尾部就是协议本身。
 *
 * ## 样板必须自洽
 *
 * 正文里出现的每一段围栏，都是模型会**照抄**的样板；样板一旦不合文法，模型
 * 抄一次就被拒一次，而它没有别的依据可循。所以样板与 {@link ./header.ts} 的
 * schema 必须互相自洽：`test/dispatch-ledger-header.test.ts` 会把正文里的
 * 每一段围栏都丢给真解析器，判不出 `ok` 就算回归。
 *
 * ## 长度上限
 *
 * 协议正文必须 ≤ {@link DISPATCH_MANDATE_PROTOCOL_MAX_CHARS} 字符。这条上限
 * 由测试守住：协议一超预算，模型的一次工具结果就撑破上下文预算。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/protocol
 */
/** 协议正文的字符上限。 */
export declare const DISPATCH_MANDATE_PROTOCOL_MAX_CHARS = 4096;
/** 完整的 Mandate v2 协议正文。 */
export declare const DISPATCH_MANDATE_PROTOCOL: string;
//# sourceMappingURL=protocol.d.ts.map