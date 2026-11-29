import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { type RelayOneStatusDto } from '../../shared/relayone-contracts.ts';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { SnapshotStore } from '../store.ts';
import { NS_RELAYONE, zh } from './locales.ts';
type Props = PropsRuntime<'conversation.input.right'> & PropsLocale<typeof NS_RELAYONE> & {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory: () => void;
};
export declare function selectRelayOneBadgeFacts(status: RelayOneStatusDto | null, lookup?: (key: keyof typeof zh) => string): ComposerQuotaFacts | null;
export declare function RelayOneComposerQuota({ directory, loadModelDirectory, t }: Props): React.JSX.Element | null;
export {};
//# sourceMappingURL=RelayOneComposerQuota.d.ts.map