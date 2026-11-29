/**
 * OpenDesign's own prefixed classes only: the key form and the advanced
 * controls, which the shared `.dsha-*` vocabulary has no expression for.
 * Everything else on the tab reuses the shared card.
 *
 * The composer meter is the one shared-markup rule kept here: every line feeds
 * the shared badge differently, and this line is the only one that hands it a
 * remaining share to draw, so the rule lives beside the card that produces the
 * figure instead of being repeated in every line's sheet.
 *
 * `.dshod-input` mirrors the input styling another line declares under an
 * unprefixed name on purpose: that class is that line's own, and a prefix of
 * ours keeps this card's look from drifting with someone else's sheet.
 */
export declare function installOpenDesignStyles(): void;
//# sourceMappingURL=styles.d.ts.map