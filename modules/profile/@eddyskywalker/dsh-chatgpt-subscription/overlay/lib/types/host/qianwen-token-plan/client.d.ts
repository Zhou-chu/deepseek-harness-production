import type { QianwenConnectionDto } from '../../shared/qianwen-token-plan-contracts.ts';
import type { QianwenCredentialStore } from './token-store.ts';
/** Explicit user-triggered connectivity check; status polling never calls this. */
export declare function testQianwenConnection(store: QianwenCredentialStore, fetchFn?: typeof fetch): Promise<QianwenConnectionDto>;
//# sourceMappingURL=client.d.ts.map