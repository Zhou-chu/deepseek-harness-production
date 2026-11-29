/**
 * 轻量同步语法高亮分词器（TypeScript / JavaScript 与 Python），直接输出宿主主题的
 * `--shiki-*` CSS 变量颜色。
 *
 * 选择内建词法扫描而非打包整套 Shiki 引擎：
 * 1. 宿主样式表（`ui-theme`）已在全局 `:root` 提供 `--shiki-*` 令牌，明暗主题自动切换零色差；
 * 2. 同步零延迟、零额外 bundle 体积，流式 `preparing` 阶段亦可逐帧平滑着色；
 * 3. 覆盖 `code_run` 常见语法：单双引号字符串、嵌套 `${...}` 模板字符串、正则表达式字面量、
 *    单/多行注释、Python 三引号字符串、关键字、内置常量、数字、函数调用与标点符号。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/codemode/highlight
 */
export type CodeLanguage = 'typescript' | 'python';
export type HighlightTokenKind = 'plain' | 'keyword' | 'string' | 'string-expression' | 'comment' | 'constant' | 'function' | 'parameter' | 'punctuation';
export interface HighlightToken {
    readonly text: string;
    readonly kind: HighlightTokenKind;
}
/** 宿主 `ui-theme/src/styles/shiki.css` 定义的标准变量表（带合理回退色以兼容测试环境）。 */
export declare const SHIKI_TOKEN_COLORS: Readonly<Record<HighlightTokenKind, string | undefined>>;
/**
 * 将完整源码切分为带颜色类别的跨行数组（每个子数组代表源码的一行）。
 */
export declare function tokenizeCodeLines(code: string, language?: CodeLanguage): HighlightToken[][];
//# sourceMappingURL=highlight.d.ts.map