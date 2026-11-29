import { type CredentialStore } from '../token-store.ts';
import { type CredentialsRecordSeam } from './credentials-compat.ts';
import type { PoolStorageBackend, PoolStorageDto, PoolStorageMode } from '../../shared/contracts.ts';
/** Store a deployment gets when no `poolStorage` is configured anywhere. */
export declare const DEFAULT_POOL_STORAGE_MODE: PoolStorageMode;
/**
 * The deployment-wide choice, as the runtime sees it.
 *
 * One plugin instance serves every provider line and one profile carries one
 * `poolStorage`, so the value is read where the lines are built and consulted
 * here. Module state rather than a constructor argument on eleven pools: a
 * parameter would have to be threaded through ten provider constructors (one of
 * which takes no options at all) to describe one deployment-wide decision.
 */
export interface PoolStorageDefaults {
    /** Where the configured value comes from; read on every resolve. */
    mode?: () => PoolStorageMode;
    /** Awaited before the mode is read, so a choice stored on disk is in place. */
    ready?: () => Promise<void>;
    /**
     * `ctx.credentials`, read on EVERY resolve rather than captured once.
     *
     * A getter because the service is deliberately not in `inject`: nothing orders
     * it before this plugin's `apply`, and a value captured there would send every
     * pool of the process down the "no ctx.credentials service" branch for the rest
     * of the process's life — `poolStorage: 'credentials'` reporting an unusable
     * store on a host that has one.
     */
    credentials?: () => CredentialsRecordSeam | undefined;
    logger?: Pick<Console, 'info' | 'warn'>;
}
/** Record the deployment-wide storage choice; call once, before any pool is built. */
export declare function configurePoolStorage(next: PoolStorageDefaults): void;
/**
 * Announce that the stored choice changed.
 *
 * Called by the settings route after the new value is on disk; every pool drops
 * the backend it cached and resolves again on its next read.
 */
export declare function poolStorageChanged(): void;
/** The revision the current choice stands at. */
export declare function poolStorageRevision(): number;
/** The configured mode, without resolving a backend. */
export declare function poolStorageMode(): PoolStorageMode;
/** Clear the deployment-wide choice, so one test cannot leak into the next. */
export declare function resetPoolStorage(): void;
/** The keyring store as this module needs it: a credential store that can be asked whether it answers. */
export interface ProbeableKeyringStore<T> extends CredentialStore<T> {
    ping(): Promise<{
        available: boolean;
        reason?: string;
    }>;
}
export interface PoolStorageRequest<T> {
    /** Configured choice; defaults to the process-wide {@link configurePoolStorage} value. */
    mode?: PoolStorageMode;
    /** Defaults to `process.platform`; explicit so every branch is testable. */
    platform?: NodeJS.Platform;
    /** Provider label, used only in the error raised on an unsupported platform. */
    displayName: string;
    /** Plain path of the pool document the keyring entry is derived from. */
    poolFile: string;
    /** Keychain / Secret Service service name, as the desktop backends already use it. */
    keychainService: string;
    /** Per-pool keychain account name (the digest of {@link poolFile}). */
    account: string;
    /** Validates and normalizes one whole pool document. */
    parsePoolData: (value: unknown) => T;
    /** `ctx.credentials` when the harness has one; absent otherwise. */
    credentials?: CredentialsRecordSeam;
    logger?: Pick<Console, 'info' | 'warn'>;
    /** Test seam: the Secret Service backend, so a probe result can be supplied. */
    keyring?: ProbeableKeyringStore<T>;
    /**
     * Test seam: the store a Windows or macOS host would use.
     *
     * DPAPI and the Keychain constructors refuse to exist on another platform, so
     * without this the desktop branches could only ever be tested on the desks they
     * belong to — which is how a platform branch ends up untested in CI.
     */
    desktopStore?: CredentialStore<T>;
}
export interface PoolStorageResolution<T> {
    store: CredentialStore<T>;
    storage: PoolStorageDto;
}
/** Human label of one backend, for the log line and for diagnostics. */
export declare function poolStorageBackendLabel(backend: PoolStorageBackend): string;
/** Whether the backend encrypts the document at rest. */
export declare function poolStorageEncrypted(backend: PoolStorageBackend): boolean;
/**
 * The pool document as a record in DSH's own credential store.
 *
 * Stored through the seam's record half (see `credentials-compat.ts`): the
 * document is this plugin's own format, and a `grant` payload is exactly the slot
 * the seam keeps for a value only its owner can interpret.
 *
 * Writes are LAST-WRITER-WINS, and honestly so. `modifyRecord` is the seam's only
 * write path and it does hand back the record as it stands under its lock, but a
 * whole pool document is written from one in-memory copy: a second process that
 * saved between this process's read and this write is overwritten. The lock makes
 * the write atomic, not the transaction. This is the same guarantee the keyring
 * backend has always given, and exactly what the `keyring` option gives — one
 * process is the normal case (one `DSH_HOME`, one host), and it is stated here
 * rather than implied away.
 */
export declare class CredentialsRecordStore<T> implements CredentialStore<T> {
    private readonly seam;
    private readonly key;
    private readonly parse;
    constructor(seam: CredentialsRecordSeam, key: string, parse: (value: unknown) => T);
    /** The `<scope>/<id>` address this pool occupies; a location, never a credential. */
    recordKey(): string;
    load(): Promise<T | null>;
    save(value: T): Promise<void>;
    clear(): Promise<void>;
}
/**
 * Resolve the pool store for one line.
 *
 * Async because `credentials` availability is a runtime fact and the configured
 * value may still be loading from disk; callers hold the promise rather than the
 * store (see `AccountPoolCore`).
 */
export declare function resolvePoolStorage<T>(request: PoolStorageRequest<T>): Promise<PoolStorageResolution<T>>;
/**
 * The store a caller-supplied backend stands in for, on this platform.
 *
 * `AccountPoolHooks.backend` replaces the STORE, not the choice, and adoption
 * harnesses use it without a `storage` to go with it. Falling back to
 * `{ backend: 'keyring', encrypted: false }` there described a backend that cannot
 * exist (the platform keyring is encrypted on every platform it exists on) and the
 * wrong one on Windows or macOS.
 */
export declare function poolStorageBackendForPlatform(platform: NodeJS.Platform): PoolStorageBackend;
/**
 * Human description of where a resolved pool lives, for diagnostics.
 *
 * A location, never a credential: the sentence the pool printed before, now
 * derived from the backend that actually won.
 */
export declare function describePoolStoragePath(platform: NodeJS.Platform, poolFile: string, storage: PoolStorageDto, keychainService: string, account: string): string;
//# sourceMappingURL=pool-storage.d.ts.map