import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { type QianwenStatusDto } from '../../shared/qianwen-token-plan-contracts.ts';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { SnapshotStore } from '../store.ts';
import { NS_QIANWEN, zh } from './locales.ts';
type Props = PropsRuntime<'conversation.input.right'> & PropsLocale<typeof NS_QIANWEN> & {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory: () => void;
};
export declare function selectQianwenBadgeFacts(status: QianwenStatusDto | null, lookup?: (key: keyof typeof zh) => string): ComposerQuotaFacts | null;
export declare function QianwenComposerQuota({ directory, loadModelDirectory, t }: Props): React.JSX.Element | null;
export {};
//# sourceMappingURL=QianwenComposerQuota.d.ts.map