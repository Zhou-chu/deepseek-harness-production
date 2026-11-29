import React from 'react';
import { type ComposerQuotaFacts } from '../common/ComposerQuotaBadge.tsx';
import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { SnapshotStore } from '../store.ts';
import type { AntigravityAcpStatusDto } from '../../shared/antigravity-acp-contracts.ts';
import { zh } from './locales.ts';
/**
 * The status shape the shared badge understands.
 *
 * The shared badge keys on a top-level `authenticated` flag because that is what
 * every account-pool line answers. This line's status nests it under `auth`,
 * because its sign-in state is a different thing (the official process's, not a
 * pool row's) - so the flag is hoisted here rather than reshaping the wire
 * contract to fit a shared component.
 */
interface BadgeStatus extends AntigravityAcpStatusDto {
    authenticated: boolean;
}
interface Props {
    directory: SnapshotStore<ModelDirectoryState>;
    loadModelDirectory(): void;
}
/**
 * The composer badge for the Antigravity line.
 *
 * It shows what the official server actually reported - plan tier and the last
 * turn's token counts - and nothing else. There is deliberately no percentage:
 * ACP publishes no remaining quota, and a badge that invented one would be the
 * single most misleading pixel on the page.
 */
export declare function AntigravityAcpComposerBadge(props: Props): React.JSX.Element;
/** What the badge says for one status read; null means there is nothing honest to show. */
export declare function factsFor(status: BadgeStatus, t: typeof zh): ComposerQuotaFacts | null;
export {};
//# sourceMappingURL=AntigravityAcpComposerBadge.d.ts.map