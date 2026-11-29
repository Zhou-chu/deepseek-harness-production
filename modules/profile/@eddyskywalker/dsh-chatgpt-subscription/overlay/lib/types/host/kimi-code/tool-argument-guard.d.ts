/**
 * Bounded, incremental defence for tool-call argument streams.
 *
 * The scanner only interprets a string followed by `:` as a JSON member key.
 * Similar text inside a string value is never counted. All state lives in one
 * tool call, so deltas may split escape sequences, keys, or UTF-16 surrogates.
 */
import type { KimiCodeRequestDiagnostic } from '../../shared/kimi-code-contracts.ts';
export type KimiToolGuardViolation = NonNullable<KimiCodeRequestDiagnostic['toolGuard']>;
export declare const TOOL_ARGUMENT_BYTES_EXCEEDED_CODE = "KIMI_TOOL_ARGUMENT_BYTES_EXCEEDED";
export declare const TOOL_ARGUMENT_REPEATED_KEY_CODE = "KIMI_TOOL_ARGUMENT_REPEATED_KEY";
export type KimiToolArgumentGuardCode = typeof TOOL_ARGUMENT_BYTES_EXCEEDED_CODE | typeof TOOL_ARGUMENT_REPEATED_KEY_CODE;
/** Whether one adapter failure belongs to the recoverable argument guard. */
export declare function isKimiToolArgumentGuardCode(code: unknown): code is KimiToolArgumentGuardCode;
/** Large source/file payloads need a different ceiling from coordination cards. */
export declare function toolArgumentLimit(toolName: string): number;
/**
 * Repair only a complete ask_user_question call whose optional field names carry
 * surrounding whitespace. One unambiguous source key and the expected value type
 * are required; collisions, underscore variants, and all other tools stay intact
 * so the execution guard can still reject payloads whose meaning is unclear.
 */
export declare function repairAskUserQuestionArgumentWhitespace(toolName: string, argumentText: string): string;
export declare class KimiToolArgumentGuard {
    private readonly toolName;
    private bytes;
    private inString;
    private escaped;
    private afterString;
    private stringRaw;
    private stringTooLong;
    private highSurrogate;
    private readonly keyGroups;
    private violation;
    constructor(toolName: string);
    observe(delta: string): KimiToolGuardViolation | undefined;
    /** Account for a trailing unmatched surrogate without leaving it unbudgeted. */
    finish(): KimiToolGuardViolation | undefined;
    private fail;
    private observeChar;
    private observeKey;
}
//# sourceMappingURL=tool-argument-guard.d.ts.map