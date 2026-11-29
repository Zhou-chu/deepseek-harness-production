import React from 'react';
/** A token count short enough to sit on one line. */
export declare function formatTokens(value: number): string;
interface Props {
    onModelChange?: () => void;
    loadModelDirectory?: () => void;
}
/**
 * The Antigravity (ACP) settings tab.
 *
 * One line here is deliberately absent: the account-pool card. This line does not
 * own accounts - the official CLI does - so rendering a pool would either be an
 * empty shell or, worse, a second place that claims to manage a sign-in it cannot
 * see. What is left is what the user actually chooses: which executable runs,
 * which models appear, the default thinking level, and how the agent's permission
 * requests are answered.
 */
export declare function AntigravityAcpSection(props: Props): React.ReactElement;
export {};
//# sourceMappingURL=AntigravityAcpSection.d.ts.map