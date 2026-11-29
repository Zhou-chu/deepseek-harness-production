import { type LineAccountQuotaClient, type LineAccountSource } from './line-registry.ts';
/** The card a data source or a capability is called for. */
export interface WidgetBoardInstance {
    id: string;
    widget: string;
    props: Record<string, unknown>;
}
/** A data source registration, as this provider fills it in. */
export interface WidgetBoardDataSourceRegistration {
    apiVersion: number;
    provider: string;
    id: string;
    read(instance: WidgetBoardInstance): unknown | Promise<unknown>;
}
/** A capability registration, as this provider fills it in. */
export interface WidgetBoardCapabilityRegistration {
    apiVersion: number;
    provider: string;
    id: string;
    title?: {
        zh: string;
        en: string;
    };
    description?: {
        zh: string;
        en: string;
    };
    input?: Record<string, unknown>;
    output?: Record<string, unknown>;
    call(instance: WidgetBoardInstance, args: unknown, signal: AbortSignal): unknown | Promise<unknown>;
}
/** The lifecycle handle one widget-type registration answers with. */
export interface WidgetBoardHandle {
    readonly provider: string;
    readonly widgets: readonly string[];
    register(registrations?: {
        dataSources?: WidgetBoardDataSourceRegistration[];
        capabilities?: WidgetBoardCapabilityRegistration[];
    }): () => void;
    dispose(): Promise<void>;
}
/** The `widgetBoard` service, as this module uses it. */
export interface WidgetBoardService {
    readonly apiVersion: number;
    registerWidgetType(registration: {
        apiVersion: number;
        provider: string;
        directory: string;
    }): Promise<WidgetBoardHandle>;
    /**
     * Present from the board generation that introduced capabilities.
     *
     * Probed, never assumed: an older board publishes no such method, and this
     * provider then registers its data sources alone instead of failing.
     */
    registerCapability?(registration: WidgetBoardCapabilityRegistration): () => void;
}
/** The scoped context an inject callback receives. */
export interface WidgetBoardScope {
    get(name: string): unknown;
    logger: {
        warn(message: string): void;
    };
    effect(callback: () => () => void, label?: string): void;
}
/**
 * The host context, narrowed to what this module touches.
 *
 * A structural subset of the Cordis `Context`, so the caller casts once at the
 * wiring site and a test can drive the real registration function with a
 * plain object.
 */
export interface WidgetBoardContext {
    inject(names: string[], callback: (scope: WidgetBoardScope) => void): void;
}
/**
 * The line registry this provider publishes when the composition hands one over.
 *
 * Deliberately a plain bag of already-resolved services rather than the pools
 * themselves: the mapping's key is a line id the board also knows, its value is
 * whatever that line's pool object is, and this module never learns which class
 * it is talking to.
 */
export interface WidgetBoardLineOptions {
    /**
     * This host's own origin, resolved per read.
     *
     * A thunk rather than a string because the web server may not have bound a
     * port yet when this provider registers, and a value captured then would be a
     * guess that outlives the fact.
     */
    origin(): string;
    /** Line id → its pool. A line with no entry is reported as not installed. */
    pools: Readonly<Record<string, LineAccountSource | undefined>>;
    /** Test seam: the HTTP client the loopback reads use. */
    fetchFn?: typeof fetch;
    /** Test seam: the whole-read budget in milliseconds. */
    timeoutMs?: number;
    /**
     * Line id → that line's quota client, for the lines that read a quota PER
     * ACCOUNT (see `LINE_ACCOUNT_QUOTA_READERS` in the registry).
     *
     * Passed through untouched: the composition holds these clients, this module
     * never learns which line they belong to, and a line omitted here is a line
     * that keeps the pool's own single-account snapshot.
     */
    accountQuotaClients?: Readonly<Record<string, LineAccountQuotaClient | undefined>>;
}
/** What {@link registerWidgetBoard} is handed. */
export interface WidgetBoardProviderOptions {
    /**
     * The per-line registry, when the composition has one.
     *
     * Absent leaves this provider with nothing to register at all — no
     * `line-card` data source and no line capabilities — which is exactly what a
     * caller that has not wired the line pools wants. There is no ChatGPT-only
     * fallback any more: one card per line is the whole contribution.
     */
    lines?: WidgetBoardLineOptions;
    /** Test seam: overrides the widget directory found from `import.meta.url`. */
    widgetsDirectory?: string;
}
/**
 * Register this plugin's board contribution, if the host has a board.
 *
 * @param ctx - The host context; only `inject` is used.
 * @param options - The line registry to publish through, and the widget directory override.
 */
export declare function registerWidgetBoard(ctx: WidgetBoardContext, options: WidgetBoardProviderOptions): void;
/**
 * This package's widget directory, resolved from the loaded module.
 *
 * `import.meta.url` points at `lib/index.js` in a built package and at a source
 * file under `src/` in a test run, so the root is found by walking up to the
 * `package.json` that names THIS package rather than by assuming a depth.
 *
 * @returns The absolute directory, or undefined when no such manifest was found.
 */
export declare function widgetsDirectory(): string | undefined;
//# sourceMappingURL=provider.d.ts.map