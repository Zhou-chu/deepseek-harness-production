import net from 'node:net';
import tls from 'node:tls';
import { buildConnector } from 'undici';
import type { SubscriptionPreferencesDto } from '../shared/contracts.ts';
export type FetchLike = typeof fetch;
/**
 * The ProxyAgent constructor options for one proxy URL.
 *
 * `allowH2` is stated only when a caller asks to pin HTTP/1.1: ProxyAgent
 * forwards whatever it is given into the per-origin Agent, and `allowH2: false`
 * is what keeps h2 out of the tunnel's ALPN offer. Every other caller gets the
 * option object it had before, byte for byte.
 */
export declare function proxyAgentOptions(uri: string, allowH2?: boolean, headersTimeoutMs?: number): {
    uri: string;
    connectTimeout: number;
    allowH2?: false;
    headersTimeout?: number;
};
/** The connector contract undici's Client accepts for its `connect` option. */
type Connector = ReturnType<typeof buildConnector>;
/**
 * A connector that offers no ALPN at all.
 *
 * This is available to callers that deliberately need a TLS hello without ALPN;
 * undici's built-in connector otherwise advertises `http/1.1`. Offering nothing
 * does not change the protocol spoken when the server falls back to HTTP/1.1.
 *
 * SNI is set explicitly because undici may hand the connector an empty
 * `servername`; callers can supply the target hostname as a fallback.
 *
 * HTTP targets keep a plain TCP connect -- the ALPN question only exists for TLS.
 * `connectTls` / `connectTcp` are the seams that keep the shape testable.
 */
export declare function buildNativeConnector(options?: {
    connectTls?: typeof tls.connect;
    connectTcp?: typeof net.connect;
    timeoutMs?: number;
}): Connector;
/**
 * Drop headers before the request is written.
 *
 * `fetch` adds `sec-fetch-mode: cors` and `accept-language: *` to every request
 * and offers no way to suppress a header it adds itself. The dispatcher is the
 * seam it hands the header list to, so a consumer that imitates a non-browser
 * client can remove them there. The wrapped dispatcher keeps the inner agent's
 * pool: this is a filter, not a new connection pool.
 */
export declare function stripDispatchHeaders<T extends object>(dispatcher: T, headers: readonly string[]): T;
export declare function normalizeProxyUrl(rawUrl: string): string;
export declare function parseWindowsProxyRegistry(stdout: string): string | null;
export declare function parseMacOsScutilProxy(stdout: string): string | null;
export interface ParseEnvProxyOptions {
    /**
     * `$DSH_HOME/.env` consulted after the process environment; `null` disables
     * the file fallback so a caller (or a test) never reads configuration behind
     * the injected environment's back.
     */
    envFile?: string | null;
}
export declare function parseEnvProxy(env?: Record<string, string | undefined>, options?: ParseEnvProxyOptions): string | null;
export interface ParseNoProxyOptions {
    /**
     * `$DSH_HOME/.env`, consulted after the process environment; `null` disables
     * the file fallback, exactly like {@link ParseEnvProxyOptions}.
     */
    envFile?: string | null;
}
/**
 * The raw `NO_PROXY` list, or an empty string when none is configured.
 *
 * Read next to the proxy itself on purpose: a proxy that a line is *told* to use
 * and a bypass list that lives somewhere else are how "the local gateway
 * suddenly goes through Clash" happens.
 */
export declare function parseNoProxy(env?: Record<string, string | undefined>, options?: ParseNoProxyOptions): string;
/**
 * Whether a host is loopback, and therefore never worth a proxy hop.
 *
 * The whole `127.0.0.0/8` block, not just `127.0.0.1`: a second loopback alias
 * is a normal way to run a local gateway, and a proxy cannot reach it any
 * better than the process itself can.
 */
export declare function isLoopbackHostname(hostname: string): boolean;
/**
 * Standard `NO_PROXY` matching: `*`, exact hosts, domain suffixes, `host:port`.
 *
 * Deliberately not CIDR: a proxy configured for this plugin is a local GUI
 * proxy, and the entries that matter are the ones a user types.
 */
export declare function noProxyBypasses(hostname: string, port: string, list: string): boolean;
/**
 * Whether a request target must skip the proxy.
 *
 * Loopback first: a local gateway behind a proxy hop is a request the proxy has
 * to refuse (or worse, forwards to itself), and the plugin's own loopback reads
 * already use a bare fetch for the same reason.
 */
export declare function shouldBypassProxy(target: URL | string, noProxyList?: string): boolean;
/**
 * GNOME's manual proxy, the Linux equivalent of the Windows registry read.
 *
 * `auto` is a PAC URL, which cannot be applied by posting through an agent, and
 * `none` means no system proxy; both fall through to the environment.
 */
export declare function parseLinuxSystemProxy(read: (key: string) => string | null): string | null;
export declare function detectSystemProxy(platform?: NodeJS.Platform, env?: Record<string, string | undefined>, readSettings?: (key: string) => string | null): string | null;
/** Called with the proxy URL the first time detection reports one after a `null`. */
export type SystemProxyListener = (proxyUrl: string) => void;
export interface ProxyFetchOptions {
    getPreferences: () => Pick<SubscriptionPreferencesDto, 'proxyMode' | 'customProxyUrl' | 'noProxy' | 'lineProxies'>;
    baseFetch?: FetchLike;
    systemProxyDetector?: () => string | null;
    /**
     * The `NO_PROXY` list, read per request (subject to the same TTL as the system
     * proxy) so an edit takes effect without a restart. A test injects this rather
     * than inheriting the machine's own bypass list.
     *
     * This is the DEPLOYMENT list (process environment, then `$DSH_HOME/.env`).
     * The settings card's own list is read from `getPreferences().noProxy` and
     * merged with it, so a user who types hosts in the card does not have to
     * abandon the file, and the file does not silently replace the card.
     */
    noProxyReader?: () => string;
    logger?: Pick<Console, 'info' | 'warn' | 'error'>;
    /**
     * The proxied transport. Defaults to undici's own `fetch`; a test injects one
     * so the "destroyed client" recovery below can be exercised without a proxy.
     */
    proxyFetchFn?: FetchLike;
}
export declare class ProxyManager {
    private readonly getPreferences;
    private readonly baseFetch;
    private readonly proxyFetchFn;
    private readonly systemProxyDetector;
    private readonly noProxyReader;
    private readonly logger?;
    private cachedSystemProxy;
    private lastSystemProxyCheck;
    private cachedNoProxy;
    private lastNoProxyCheck;
    private detected;
    private readonly proxyListeners;
    private readonly agents;
    /** One shaping wrapper per pooled dispatcher, so a pool keeps a stable identity. */
    private readonly shaped;
    constructor(options: ProxyFetchOptions);
    getSystemProxy(force?: boolean): string | null;
    /**
     * The active `NO_PROXY` list, re-read at most once per TTL.
     *
     * Two sources, one answer: the deployment list from {@link ProxyFetchOptions.noProxyReader}
     * and the list the settings card stores in `getPreferences().noProxy`. Neither
     * replaces the other, because the card is the discoverable place and the
     * environment file is the deployment-level place.
     *
     * A reader that throws (an unreadable `$DSH_HOME/.env`) reads as "no bypass
     * list", never as "bypass everything": the wrong guess in that direction would
     * take an active proxy away from every line at once. The same applies to one
     * source failing: the other source still answers.
     */
    getNoProxyList(force?: boolean): string;
    /** Both bypass sources, canonicalized and concatenated; each failure reads as empty. */
    private readNoProxyList;
    /**
     * Observe the system proxy becoming known.
     *
     * A proxy that appears after startup — or a first detection that failed — otherwise leaves every
     * consumer on the decision it made at load, because `null` reads the same for "no proxy" and for
     * "detection failed".
     *
     * @param listener - called with the detected proxy URL; a throw from it is ignored.
     * @returns the disposer that stops observing.
     */
    onSystemProxyDetected(listener: SystemProxyListener): () => void;
    /**
     * The proxy one provider line actually uses.
     *
     * With a `line`, that line's own entry decides: an absent entry is the
     * shipped `auto` default, so a fresh install keeps following the machine and
     * a line a user never opened is not silently forced direct. Without a
     * `line`, the retired shared pair answers — kept only so an older caller (or
     * a deployment pinning the old field) still resolves to what it always did.
     *
     * @param line - Provider id whose entry should decide, or undefined for the
     *   legacy shared setting.
     * @returns the proxy URL in force, or null for a direct connection.
     */
    resolveActiveProxyUrl(line?: string): string | null;
    private getOrCreateAgent;
    /**
     * The dispatcher for one credential's direct (unproxied) traffic.
     *
     * Node's global fetch pools every origin in one process-wide agent, so a
     * credentialed request cannot be given a private connection through it. The
     * pooled path therefore dispatches through undici's own fetch with an agent of
     * its own; HTTP/1.1 stays the default, because that is what the global fetch
     * this replaces would have spoken.
     */
    private getOrCreateDirectAgent;
    /** Store a dispatcher, retiring the oldest pool once the bound is reached. */
    private remember;
    /** Hand one request to a specific dispatcher through undici's fetch. */
    private dispatchWith;
    /**
     * A fetch that follows this manager's proxy policy, with optional protocol and
     * credential pins for one consumer.
     *
     * `allowH2: false` keeps TLS at HTTP/1.1 for callers that require it; the native
     * `language_server` speaks HTTP/1.1, and the direct path this manager falls
     * back to is Node's global fetch, which offers http/1.1 only - without the pin
     * the same route would speak h2 behind a proxy and HTTP/1.1 without one.
     *
     * `credentialPools: true` gives every distinct credential its own connection
     * pool on both paths, which is what keeps a multi-account rotation from being
     * visible as one connection carrying several identities.
     */
    createFetch(overrides?: {
        /**
         * The provider line this fetch speaks for.
         *
         * It decides BOTH the proxy in force and the dispatcher cache key: two
         * lines configured with different proxies must never share one `ProxyAgent`,
         * or the second line silently borrows the first one's tunnel.
         */
        line?: string;
        allowH2?: boolean;
        credentialPools?: boolean;
        /** Header names to drop before the request is written; see {@link stripDispatchHeaders}. */
        stripHeaders?: readonly string[];
        /** Offer no ALPN on unproxied connections. Proxied ones cannot: ProxyAgent owns their connector. */
        omitAlpn?: boolean;
        /** Response-header deadline for this consumer; other callers keep undici's default. */
        headersTimeoutMs?: number;
    }): FetchLike;
    dispose(): void;
}
export {};
//# sourceMappingURL=proxy-manager.d.ts.map