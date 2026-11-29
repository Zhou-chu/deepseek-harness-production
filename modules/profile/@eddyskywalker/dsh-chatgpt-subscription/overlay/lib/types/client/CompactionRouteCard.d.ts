import type { SubscriptionPreferencesDto } from '../shared/contracts.ts';
import type { SubscriptionApi } from './api.ts';
/** Labels the settings page supplies, so this card carries no locale of its own. */
export interface CompactionRouteCardLabels {
    title: string;
    hint: string;
    provider: string;
    model: string;
    save: string;
    clear: string;
    change: string;
    /** Shown as the current value when no route is configured. */
    follow: string;
    saved: string;
    failed: string;
    /** Shown when the chosen model cannot take video, so compaction would fall back. */
    noVideo: string;
    /** Shown when the chosen model cannot take images, so they become placeholders. */
    noImage: string;
    empty: string;
}
export interface CompactionRouteCardProps {
    readonly api: SubscriptionApi;
    readonly preferences: SubscriptionPreferencesDto | null;
    readonly disabled?: boolean;
    readonly labels: CompactionRouteCardLabels;
    readonly onSaved: (preferences: SubscriptionPreferencesDto) => void;
}
/**
 * Choose the model an automatic compaction summarizes on.
 *
 * The route lives in this plugin's preferences and is applied by the host's
 * `llm/stream` listener, so a saved choice takes effect on the next compaction
 * without a restart. Both selects are needed together: a model id alone belongs
 * to no route.
 *
 * The picker loads its directory on demand rather than on mount: opening the
 * settings page must not cost a request to every line (that page is opened for
 * unrelated reasons all the time), and the card already knows the saved route
 * from the status it was rendered with.
 */
export declare function CompactionRouteCard({ api, preferences, disabled, labels, onSaved }: CompactionRouteCardProps): React.JSX.Element;
//# sourceMappingURL=CompactionRouteCard.d.ts.map