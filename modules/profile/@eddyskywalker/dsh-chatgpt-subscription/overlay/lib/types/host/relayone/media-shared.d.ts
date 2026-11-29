import { HarnessError } from '@deepseek-ai/dsh-llm';
import type { RelayOneModelKind } from '../../shared/relayone-contracts.ts';
import type { RelayOneCatalogManager } from './catalog-manager.ts';
import type { RelayOneCredentialStore, RelayOneSettingsStore } from './token-store.ts';
import type { RelayOneModelEntry } from './model-catalog.ts';
export interface RelayOneMediaStores {
    store: RelayOneCredentialStore;
    settingsStore: RelayOneSettingsStore;
    catalog: RelayOneCatalogManager;
}
export declare function relayOneMediaCredential(stores: RelayOneMediaStores): Promise<string>;
export declare function resolveRelayOneMediaModel(stores: RelayOneMediaStores, kind: Extract<RelayOneModelKind, 'image' | 'video'>, requested?: string): Promise<RelayOneModelEntry>;
export declare function relayOneMediaOptions(value: unknown, reserved: readonly string[]): Record<string, unknown>;
export declare function relayOneMediaError(response: Response, operation: string, apiKey?: string): Promise<HarnessError>;
export declare function relayOneRecord(value: unknown): Record<string, unknown> | null;
export declare const relayOneText: (value: unknown) => string | undefined;
export declare function relayOneSleep(ms: number, signal?: AbortSignal): Promise<void>;
//# sourceMappingURL=media-shared.d.ts.map