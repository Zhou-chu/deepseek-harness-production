/**
 * The hub's provider registry: one descriptor per subscription line.
 *
 * This is the single place the overview learns what a line is called, what
 * its card looks like, how its enable switch talks to the host, and which
 * section the detail page mounts. Adding a line to the hub means adding one
 * entry here — the overview, the navigation and the card rendering all read
 * this table.
 */
import type { ReactElement } from 'react';
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { HubProviderId } from './brand-icons.tsx';
/** What the detail page hands to a mounted section. */
export interface HubDetailRenderProps {
    t: (key: any) => string;
    onModelChange?: () => void;
    /** The settings.section runtime props (close, etc.) the host slot passes in. */
    runtime: PropsRuntime<'settings.section'>;
}
export interface HubProviderDescriptor {
    id: HubProviderId;
    /**
     * Neutral literal name, used when the active language pack has no entry for
     * this card. The rendering path asks the dictionary first (see
     * {@link hubCardName}); this is the fallback, not the usual output.
     */
    name: string;
    /**
     * Commit an enable/disable to the line's own settings endpoint.
     *
     * The overview deliberately reuses each line's existing mutation route
     * rather than adding a second mutator to the aggregated overview route —
     * the aggregated route stays read-only, and every line keeps exactly one
     * place that writes its `enabled` flag. Null when the line has no switch.
     */
    setEnabled: ((enabled: boolean) => Promise<void>) | null;
    renderDetail(props: HubDetailRenderProps): ReactElement;
}
/** Card order on the overview; also the former tab order. */
/**
 * Card name for one provider in the language in force.
 *
 * The dictionary owns the name so a language pack can translate it; the
 * descriptor's literal is what a build without that key renders, and comparing
 * the lookup against the key itself is how a miss is recognised (the locale
 * service answers with the key when nothing declares it).
 *
 * @param descriptor - Provider whose card is being rendered.
 * @param t - Bound translator of the hub's namespace.
 * @returns Localized card name.
 */
export declare function hubCardName(descriptor: HubProviderDescriptor, t: (key: string) => string): string;
export declare const HUB_PROVIDERS: readonly HubProviderDescriptor[];
export declare function hubProviderDescriptor(id: string): HubProviderDescriptor | undefined;
//# sourceMappingURL=providers.d.ts.map