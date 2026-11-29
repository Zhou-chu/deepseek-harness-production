export declare const STYLE_ID = "dsh-workbuddy-settings-style";
/**
 * WorkBuddy-only additions to the shared settings design system.
 *
 * The base control styles ('.dsha-page', '.dsha-group', '.dsha-models', the
 * account card, the composer badge, …) come from the stylesheet the sibling
 * routes install, in the same order the client installs them, so this file
 * declares only what stays unique to this card: the mono credential domain, the
 * login-progress action row, the guardrail/at-rest controls and the whole-pool
 * state banner.
 *
 * Two rules hold for everything here, and both are cheap to break by accident:
 *
 *   - every selector this line introduces is 'dsh-wb-'-prefixed, so it cannot
 *     collide with a sibling line's class of the same name;
 *   - nothing here redefines a shared primitive. A '.dsha-' selector may only
 *     appear as the shared class this card actually renders, never as a new
 *     definition — the shared sheet is the one place a primitive is described.
 */
export declare function installWorkBuddyStyles(): void;
//# sourceMappingURL=styles.d.ts.map