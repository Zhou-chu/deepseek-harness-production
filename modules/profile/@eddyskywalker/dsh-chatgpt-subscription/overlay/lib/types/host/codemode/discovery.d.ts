/**
 * 程序内的工具发现 API：`code_tools_list` / `code_tools_search` / `code_tools_describe`。
 *
 * 三个都是注册表上的**普通工具**，因此只存在于本预设里，也必然被本包自己的名字规则遮蔽——
 * 模型只能在程序内部调用它们，这与「遮蔽的工具只能从程序里够到」是同一条规则。
 *
 * 它们走完整执行管线（参数校验、策略、审批、守卫、超时），不是旁路接口。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/discovery
 */
import type { CatalogEntry } from './transport.ts';
import type { CodemodeRules } from './rules.ts';
/** 一条公开的检索结果。 */
export interface ToolHit {
    /** 工具名。 */
    readonly name: string;
    /** 描述。 */
    readonly description: string;
    /** namespace（MCP 服务端名或 `plugin`）。 */
    readonly namespace: string;
}
/**
 * 造三个发现工具（外加可选的 `code_debug`）。
 *
 * @param rules - 已归一化的规则。
 * @param catalog - 当前清单的读取函数。
 * @param debug - 调试信息读取函数（`code_debug` 用）。
 * @returns 原始工具定义数组。
 */
export declare function createDiscoveryDefinitions(rules: CodemodeRules, catalog: () => readonly CatalogEntry[], debug: () => unknown): unknown[];
/** 一个工具名所属的 namespace。 */
export declare function namespaceOfName(name: string): string;
//# sourceMappingURL=discovery.d.ts.map