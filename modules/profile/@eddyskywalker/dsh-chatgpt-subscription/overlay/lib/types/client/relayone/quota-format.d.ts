import type { RelayOneQuotaDto } from '../../shared/relayone-contracts.ts';
export declare function relayOneQuotaAmount(value: number | null, quotaPerUnit: number | null): string | null;
export declare function relayOneQuotaIsUnlimited(quota: RelayOneQuotaDto): boolean;
export declare function relayOneQuotaText(quota: RelayOneQuotaDto): string | null;
export declare function relayOneQuotaAccountText(quota: RelayOneQuotaDto): string | null;
//# sourceMappingURL=quota-format.d.ts.map