/**
 * 结果引用存储：内容寻址、原子写入、按字节安全分页。
 *
 * 三条不变量：
 *
 * 1. **原文逐字保存**。文件名是原文 UTF-8 字节的 sha256，所以同一份内容重复入库是幂等的，
 *    也不可能有一条引用悄悄指向别的字节。
 * 2. **历史 preview 与存储生命周期无关**。过期/淘汰/释放只影响「还能不能读到原文」，
 *    已经写进历史的那段预览文本是常量 —— 本模块从不接触历史。
 * 3. **只删具体文件**。淘汰按 mtime 逐个 `rm` 文件，绝不递归删除任何目录。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/store
 */
import { type ResultPage, type ResultPageQuery, type ResultPutInput, type ResultReferenceStore, type StoredResultReference } from './contracts.ts';
/** 引用前缀。 */
export declare const RESULT_REFERENCE_PREFIX = "ref://";
/**
 * 拼一条引用。digest 必须是 64 位小写十六进制，否则分页时会拒绝解析。
 * @param sessionId - 会话 id。
 * @param digest - 原文 sha256。
 * @returns `ref://<session>/<digest>`。
 */
export declare function formatResultRefId(sessionId: string, digest: string): string;
/**
 * 解析一条引用。
 * @param refId - 待解析的引用。
 * @returns 会话与 digest；形状不合法时 undefined。
 */
export declare function parseResultRefId(refId: string): {
    sessionId: string;
    digest: string;
} | undefined;
/** `FileResultReferenceStore` 的构造选项；全部可选，零参构造走 {@link defaultResultStoreRootDir}。 */
export interface FileResultReferenceStoreOptions {
    /** 根目录；不传则用 `<DSH_HOME>/storages/cache-warmup`。 */
    rootDir?: string;
    /** 单结果字节上限。 */
    maxResultBytes?: number;
    /** 每 session 字节总量上限。 */
    maxSessionBytes?: number;
    /** 引用有效期（毫秒）；不传表示不过期。 */
    ttlMs?: number;
    /** 时钟（毫秒），只用于有效期判定与记录时刻；测试可注入。 */
    now?: () => number;
}
/**
 * 默认根目录。
 *
 * 每次调用都重新解析 `DSH_HOME`，所以构造之后再改环境变量（测试、多 profile）
 * 仍然生效；这也是零参构造能安全地只拿一个惰性默认值的原因。
 * @returns 默认根目录的绝对路径。
 */
export declare function defaultResultStoreRootDir(): string;
/**
 * 文件系统结果存储。
 *
 * 目录布局：`<rootDir>/<sessionId>/<sha256>.txt`。会话 id 已经是单个安全路径段，
 * 所以「另一个 session 的引用」在路径上就构造不出来；即便如此 page 仍然先做归属校验，
 * 免得将来换布局时丢掉这道闸。
 */
export declare class FileResultReferenceStore implements ResultReferenceStore {
    private readonly options;
    private resolvedRootDir;
    /** @param options - 根目录与上限；全部可选。 */
    constructor(options?: FileResultReferenceStoreOptions);
    /** 当前生效的根目录。 */
    rootDir(): string;
    /** 单结果字节上限。 */
    private maxResultBytes;
    /** 每 session 字节总量上限。 */
    private maxSessionBytes;
    /** 当前时钟。 */
    private now;
    /** 一个会话的目录。 */
    private sessionDir;
    /** 一个会话里一个 digest 的文件路径。 */
    private fileFor;
    /**
     * 保存原文。
     *
     * 幂等：文件已存在就直接返回同一个 refId，不重写、不改 mtime。
     * 原子：先写同目录的临时文件再 rename，读到一半的引用不可能存在。
     * 权限：写 0600（Windows 上是尽力而为，测试按平台跳过权限断言）。
     */
    put(input: ResultPutInput): Promise<StoredResultReference>;
    /**
     * 按 session 预算淘汰最旧的原文。
     *
     * 只按 mtime 从旧到新单个删除；删的是具体文件，路径来自 readdir，不含目录递归。
     * 淘汰永远不改任何历史 preview —— 那是调用方已经拿走的文本。
     */
    private enforceSessionBudget;
    /**
     * 读一页。
     *
     * 归属校验在碰文件系统之前完成：别人的引用不会告诉你它存在不存在。
     */
    page(input: ResultPageQuery): Promise<ResultPage>;
    /**
     * 释放一条引用：只删这一个具体文件，缺了就当已经释放（返回 false）。
     * 清理路径上不抛文件系统错误，免得在 finally 里把原始异常顶掉。
     */
    release(input: {
        sessionId: string;
        refId: string;
    }): Promise<boolean>;
}
//# sourceMappingURL=store.d.ts.map