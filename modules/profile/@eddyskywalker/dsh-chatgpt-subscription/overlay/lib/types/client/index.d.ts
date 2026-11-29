import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type LocaleKey } from './locales.ts';
import { type ClaudeLocaleKey } from './claude/locales.ts';
import { type CommandCodeLocaleKey } from './command-code/locales.ts';
import { type KimiCodeLocaleKey } from './kimi-code/locales.ts';
import { type MinimaxCodeLocaleKey } from './minimax-code/locales.ts';
import { type GlmCodingPlanLocaleKey } from './glm-coding-plan/locales.ts';
import { type OllamaLocaleKey } from './ollama/locales.ts';
import { type AntigravityAcpLocaleKey } from './antigravity-acp/locales.ts';
import { type StepCodeLocaleKey } from './step-code/locales.ts';
import { type ClinePassLocaleKey } from './cline-pass/locales.ts';
import { type QoderLocaleKey } from './qoder/locales.ts';
import { type OpenDesignLocaleKey } from './opendesign/locales.ts';
import { type ProgressUpdatesLocaleKey } from './progress-updates/locales.ts';
import { type WorkBuddyLocaleKey } from './workbuddy/locales.ts';
import { type QianwenLocaleKey } from './qianwen-token-plan/locales.ts';
import { type RelayOneLocaleKey } from './relayone/locales.ts';
import { type SubagentLocaleKey } from './subagent/locales.ts';
import { type DispatchLedgerLocaleKey } from './dispatch-ledger/locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    /**
     * Every namespace this plugin registers, typed by that line's own dictionary.
     *
     * These were `any`, which made a renamed or misspelled key invisible to the
     * compiler: the card rendered the key name itself and only a human noticed.
     * Each line exports its key union beside its dictionaries, so this map is now
     * the compile-time half of the locale contract.
     */
    interface LocaleNamespaceMap {
        'dsh-chatgpt-subscription': LocaleKey;
        'dsh-claude': ClaudeLocaleKey;
        'dsh-command-code': CommandCodeLocaleKey;
        'dsh-kimi-code': KimiCodeLocaleKey;
        'dsh-minimax-code': MinimaxCodeLocaleKey;
        'dsh-glm-coding-plan': GlmCodingPlanLocaleKey;
        'dsh-ollama': OllamaLocaleKey;
        'dsh-antigravity-acp': AntigravityAcpLocaleKey;
        'dsh-step-code': StepCodeLocaleKey;
        'dsh-cline-pass': ClinePassLocaleKey;
        'dsh-qoder': QoderLocaleKey;
        'dsh-opendesign': OpenDesignLocaleKey;
        'dsh-progress-updates': ProgressUpdatesLocaleKey;
        'dsh-workbuddy': WorkBuddyLocaleKey;
        'dsh-subagent-settings': SubagentLocaleKey;
        'dsh-dispatch-ledger': DispatchLedgerLocaleKey;
        'dsh-qianwen-token-plan': QianwenLocaleKey;
        'dsh-relayone': RelayOneLocaleKey;
    }
}
export declare const inject: string[];
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map