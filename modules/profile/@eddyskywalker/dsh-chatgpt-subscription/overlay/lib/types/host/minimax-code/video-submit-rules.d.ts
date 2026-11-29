export declare const MAX_REFERENCE_IMAGES = 9;
export declare const MAX_REFERENCE_VIDEOS = 3;
export declare const MAX_REFERENCE_AUDIOS = 3;
export declare const MAX_REFERENCE_MEDIA_TOTAL = 12;
export declare function minimaxModelSupportsReferenceMedia(model: string): boolean;
export interface MinimaxGenerationMediaInput {
    readonly inputImagePath?: string;
    readonly lastFrameImagePath?: string;
    readonly referenceType?: string;
    readonly referenceImagePaths?: readonly string[];
    readonly referenceVideoPaths?: readonly string[];
    readonly referenceVideoDurationSeconds?: readonly number[];
    readonly referenceAudioPaths?: readonly string[];
}
export declare function assertGenerationMediaLimits(input: MinimaxGenerationMediaInput, model: string): void;
export declare function stableJsonKey(value: unknown): string;
export declare function videoSubmissionKey(sessionId: string | undefined, turn: string | number | undefined, body: unknown): string;
/**
 * Whether a submission key is precise enough to REFUSE a repeat on.
 *
 * The key is only meaningful WITHIN one session and turn. When the runtime
 * exposes neither, the key degrades to the request body alone - and then two
 * genuinely different requests in the same process would carry the same key,
 * so the guard would refuse a generation the user actually asked for.
 *
 * A false refusal is worse than a missed duplicate: a missed duplicate costs
 * one extra generation, while a false refusal blocks the request outright. The
 * guard therefore stays INACTIVE without a session identity, and the caller's
 * own retry discipline carries that case.
 *
 * @param sessionId - the session the call belongs to, when known.
 * @param turn - the turn within it, when known.
 * @returns true when the key identifies one request in one session turn.
 */
export declare function isPreciseSubmissionKey(sessionId: string | undefined, turn: string | number | undefined): boolean;
export declare function attemptedVideoSubmissionFor(key: string): string | undefined;
export declare function recordVideoSubmissionAttempt(key: string, taskId?: string): void;
export declare function attemptedVideoSubmissionCount(): number;
export declare function resetVideoSubmissionGuard(): void;
//# sourceMappingURL=video-submit-rules.d.ts.map