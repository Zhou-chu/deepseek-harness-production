import type { RelayOneModelDto, RelayOneModelKind, RelayOneProtocol, RelayOneReasoningEffort } from '../../shared/relayone-contracts.ts';
import type { RelayOneSettings } from './token-store.ts';
export interface RelayOneModelEntry {
    id: string;
    name: string;
    kind: RelayOneModelKind;
    groups: readonly string[];
    endpoints: readonly string[];
    protocol: RelayOneProtocol | null;
    vendor: string | null;
    description: string | null;
    contextWindow: number;
    maxOutputTokens: number;
    reasoningEfforts: readonly RelayOneReasoningEffort[];
    supportsImages: boolean;
    /** Model-specific media billing/input schema published by /api/pricing. */
    parameterSchema: Readonly<Record<string, unknown>> | null;
}
interface UpstreamModel {
    id: string;
    ownedBy: string | null;
    endpoints: readonly string[];
}
interface PricingRecord {
    groups: readonly string[];
    endpoints: readonly string[];
    vendorId: number | null;
    description: string | null;
    tags: string;
    parameterSchema: Readonly<Record<string, unknown>> | null;
}
interface PricingCatalog {
    rows: ReadonlyMap<string, PricingRecord>;
    vendors: ReadonlyMap<number, string>;
}
/** Parse the OpenAI-shaped /v1/models envelope. Only these ids are callable by the key. */
export declare function parseRelayOneModelListing(payload: unknown): UpstreamModel[];
export declare function parseRelayOnePricing(payload: unknown): PricingCatalog;
interface AdaptiveThinkingPolicy {
    efforts: readonly RelayOneReasoningEffort[];
    enabledByDefault: boolean;
    allowsTemperatureWhenOff: boolean;
}
/**
 * Public Messages capabilities, not the Claude Code subscription's OAuth/betas.
 * https://platform.claude.com/docs/en/build-with-claude/thinking#when-thinking-turns-on
 * https://platform.claude.com/docs/en/build-with-claude/effort#effort-levels
 */
export declare function relayOneClaudeAdaptiveThinking(id: string): AdaptiveThinkingPolicy | undefined;
export declare function isRelayOneOpenAIModel(id: string, vendor: string | null): boolean;
/** Host-side protocol policy; clients render the result instead of inferring from a name. */
export declare function selectRelayOneProtocol(id: string, vendor: string | null, endpoints: readonly string[], kind?: RelayOneModelKind): RelayOneProtocol | null;
/** Merge live accessibility with public metadata. Public-only models are deliberately not added. */
export declare function mergeRelayOneCatalog(listingPayload: unknown, pricingPayload?: unknown): RelayOneModelEntry[];
export declare function relayOneProtocolLabel(protocol: RelayOneProtocol | null): string;
export declare function describeRelayOneModel(entry: RelayOneModelEntry): string;
export declare function convergeRelayOneEnabledModelIds(catalog: readonly RelayOneModelEntry[], selected: readonly string[] | null): string[] | null;
export declare function relayOneModelOptions(catalog: readonly RelayOneModelEntry[], settings: RelayOneSettings): RelayOneModelDto[];
export declare function resolveRelayOneModel(catalog: readonly RelayOneModelEntry[], id: string): RelayOneModelEntry | undefined;
export declare function relayOneCatalogGroups(catalog: readonly RelayOneModelEntry[]): string[];
/** Stable content fingerprint; reference equality is not a change detector. */
export declare function relayOneCatalogFingerprint(catalog: readonly RelayOneModelEntry[]): string;
/** The production snapshot writer uses this exact record shape. */
export declare function persistedRelayOneModelRecord(entry: RelayOneModelEntry): Record<string, unknown>;
/** Parser paired with persistedRelayOneModelRecord; malformed snapshots are rejected as a whole. */
export declare function parsePersistedRelayOneModelEntries(value: unknown): RelayOneModelEntry[] | undefined;
export declare function isRelayOneProtocolUnsupported(status: number, detail: string): boolean;
export declare function fallbackRelayOneProtocol(entry: RelayOneModelEntry, current: RelayOneProtocol): RelayOneProtocol | null;
export {};
//# sourceMappingURL=model-catalog.d.ts.map