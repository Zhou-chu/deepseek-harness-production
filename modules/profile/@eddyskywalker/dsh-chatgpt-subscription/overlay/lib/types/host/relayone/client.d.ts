import type { RelayOneConnectionDto } from '../../shared/relayone-contracts.ts';
import type { RelayOneCatalogManager } from './catalog-manager.ts';
/** Explicit connectivity check: authenticates through the real model listing, never a paid generation. */
export declare function testRelayOneConnection(catalog: RelayOneCatalogManager): Promise<RelayOneConnectionDto>;
//# sourceMappingURL=client.d.ts.map