/**
 * The proxy card one provider line owns.
 *
 * Before this component the plugin had ONE proxy setting for all thirteen
 * lines, rendered inside the ChatGPT card. A Chinese mixed network needs the
 * opposite: the foreign lines go through the local Clash, a domestic endpoint
 * must not. Flipping the shared setting repainted every line at once, and the
 * "direct" side effect (bare `fetch`) silently changed whether other middleware
 * saw the traffic at all.
 *
 * One component serves every line so the twelve cards cannot drift: each passes
 * its own provider id and reads/writes the same preference shape through the
 * same plugin route. The copy lives in the plugin's own namespace (zh + en
 * built in, ru in the language pack), so a line card does not have to carry a
 * second dictionary just for this section.
 *
 * The BYPASS list is deliberately NOT per-line: a bypass is a host-level fact
 * ("`copilot.tencent.com` is reachable directly"), and thirteen copies of it
 * would mean a user fixes one line and leaves twelve broken. Every card shows
 * the same list and says so.
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/client/common/LineProxySection
 */
import React from 'react';
import type { LineProxyProviderId, LineProxiesDto, SubscriptionPreferencesDto, SubscriptionPreferencesUpdateDto } from '../../shared/contracts.ts';
/** The proxy facts one provider page needs, as `GET /proxy` answers them. */
export interface LineProxySnapshot {
    lineProxies: LineProxiesDto;
    noProxy: string | null;
    detectedProxy: string | null;
    activeProxies: Partial<Record<LineProxyProviderId, string | null>>;
}
export interface LineProxySectionProps {
    /** Provider id this card writes to; must be one of LINE_PROXY_PROVIDER_IDS. */
    line: LineProxyProviderId;
    /**
     * Read the shared snapshot; called on mount and after every save.
     * Defaults to this plugin's own `/proxy` route.
     */
    fetchSnapshot?: () => Promise<LineProxySnapshot>;
    /** Save one preference patch. Defaults to this plugin's `/preferences/update`. */
    onSave?: (patch: SubscriptionPreferencesUpdateDto) => Promise<void>;
    /** Distinguishes the input ids when several cards are mounted at once. */
    idPrefix?: string;
    /**
     * A snapshot the card already holds (the ChatGPT tab reads one with its
     * status), which removes the extra request and keeps that card speaking
     * only to its own routes. Absent means "read `/proxy`".
     */
    snapshot?: LineProxySnapshot | null;
}
/**
 * The proxy card for one provider line: mode, custom address, and the shared
 * bypass list.
 *
 * Drafts are local so typing does not round-trip; saving posts the field and
 * clears the draft once the host has answered with the canonical form (the host
 * normalizes the list and the URL, and what it answers is what the matcher
 * reads).
 */
export declare function LineProxySection({ line, fetchSnapshot, onSave, idPrefix, snapshot: provided }: LineProxySectionProps): React.JSX.Element;
/**
 * Read that snapshot from the plugin's own proxy route.
 *
 * The same route serves every card, so saving from one card and reading from
 * another always sees the same document.
 * @param base - Plugin route prefix (`ROUTE_PREFIX`).
 * @returns the parsed snapshot.
 */
export declare function fetchLineProxySnapshot(base: string): Promise<LineProxySnapshot>;
/**
 * Write one preferences patch through the plugin route.
 * @param base - Plugin route prefix (`ROUTE_PREFIX`).
 * @param patch - Preferences to merge.
 * @returns the refreshed preferences.
 */
export declare function savePreferences(base: string, patch: SubscriptionPreferencesUpdateDto): Promise<SubscriptionPreferencesDto>;
//# sourceMappingURL=LineProxySection.d.ts.map