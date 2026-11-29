import React from 'react';
interface Props {
    onModelChange?: () => void;
    loadModelDirectory?: () => void;
}
/**
 * The OpenDesign tab.
 *
 * The account card, its badges and the rotation picker are the shared
 * {@link AccountPoolSection}, so this line looks like every other provider tab
 * by construction. What is written here is only what is genuinely OpenDesign's:
 * pasting a console-issued API key, the catalog sync, and the plan/credit card
 * fed by the billing summary. That summary needs a control key, which only a
 * browser sign-in issues: a pasted key gets the explanation, never an invented
 * figure.
 */
export declare function OpenDesignSection(props: Props): React.ReactElement;
export {};
//# sourceMappingURL=OpenDesignSection.d.ts.map