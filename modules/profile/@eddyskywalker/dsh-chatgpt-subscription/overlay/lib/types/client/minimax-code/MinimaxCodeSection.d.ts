/**
 * The MiniMax Code settings card.
 *
 * Markup only: every piece of state, every effect and every request this card
 * makes lives in 'useMinimaxCodeSection.ts', which returns one named shape the
 * JSX below reads. The two files are the split of a single 915-line component —
 * the behaviour is unchanged, and this one should stay render-shaped.
 */
import React from 'react';
import { type MinimaxCodeSectionProps } from './useMinimaxCodeSection.ts';
/**
 * Minutes still left on the access token, or null once it has run out.
 *
 * MiniMax Code's token lives about ONE HOUR — measured, not the day an earlier
 * note assumed — so minutes are the unit the card reports: hours would turn the
 * whole remaining life into a single digit and hide the point at which the Host
 * renews the credential. One decimal is kept, so a countdown that is running
 * out reads as 0.4 rather than as nothing; below one minute the token is
 * treated as already gone.
 */
export declare function remainingMinutes(expiresAtMs: number | undefined): string | null;
export declare function MinimaxCodeSection({ onModelChange }: MinimaxCodeSectionProps): React.JSX.Element;
//# sourceMappingURL=MinimaxCodeSection.d.ts.map