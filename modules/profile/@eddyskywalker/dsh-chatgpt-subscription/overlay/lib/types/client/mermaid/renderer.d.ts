/**
 * 判断一个 `<code>` 是不是要渲染的 mermaid 代码块。
 *
 * 判据按优先级排列，命中即返回：
 *   1. `<code>` 自身或祖先带 mermaid 类；
 *   2. 平台代码块 banner 上的语言标签等于 mermaid（一票通过）；
 *   3. banner 上是别的具体语言（ts、json …）时直接否掉，绝不看正文（一票否决）；
 *   4. 语言标签读不到、或只是平台占位文案（「代码块」/「Code block」）时，退回正文判断：
 *      剥掉 %%{init}%% / %% 注释 / frontmatter 这类前置噪音后，以 mermaid 图型关键字开头即命中。
 *
 * 第 4 条只在「拿不到具体语言」时启用：一个标了 ts、正文里出现 graph 字样的块不该被当成
 * mermaid —— 它在第 3 条就被否掉了。占位符之所以等同于「没标签」，是因为 mermaid 不在
 * highlighter 的语言表里，主聊天区显示的就是占位文案，而不是 "mermaid"。
 * 不用 mermaid.detectType 做判据 —— 实测它在未加载的图型上会抛 UnknownDiagramError，连
 * flowchart 都抛，靠不住。
 *
 * @param codeEl - 待判定的 `<code>` 元素。
 * @returns 需要渲染时的宿主容器与源码；不是 mermaid 代码块时返回 null。
 */
export declare function findMermaidCandidate(codeEl: HTMLElement): {
    host: HTMLElement;
    code: string;
} | null;
export declare function scanAndRenderMermaid(): void;
export declare function setupMermaidObserver(): () => void;
//# sourceMappingURL=renderer.d.ts.map