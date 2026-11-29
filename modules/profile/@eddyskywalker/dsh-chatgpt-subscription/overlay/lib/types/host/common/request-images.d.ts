/**
 * Image resolution, byte budgeting and data-URL handling for one request.
 *
 * Shared by the provider lines that send inline images, because the budget is a
 * property of the deployment rather than of any one endpoint, and because two
 * lines that budget differently send different request bytes for the same picture.
 *
 * The notable decision is SCALE, not drop: see {@link resolveRequestImages}.
 *
 * @module dsh-chatgpt-subscription/request-images
 */
import type { GenerateOptions } from "./llm-compat.ts";
import type { AttachmentStore, ImageAttachmentRef } from "@deepseek-ai/dsh-attachment";
/**
 * Attachment seam this route needs: verified bytes for one durable image, and a
 * downscaled request version of one that does not fit the image budget.
 *
 * Every harness generation in the peer range declares readImageRequest; a
 * backend that cannot derive request versions rejects the call, and that
 * rejection is handled like any other unreadable image.
 */
export type AttachmentImageReader = Pick<AttachmentStore, 'readImage' | 'readImageRequest'>;
/** One durable user image resolved for an in-flight request, or proven unreadable. */
export type ResolvedRequestImage = {
    readonly kind: 'inline';
    readonly mediaType: string;
    readonly data: string;
} | {
    readonly kind: 'unavailable';
};
/** Resolved images keyed by durable attachment id; consumed by one request build. */
export type ResolvedRequestImages = ReadonlyMap<string, ResolvedRequestImage>;
export declare const NO_RESOLVED_IMAGES: ResolvedRequestImages;
/**
 * Base64 image payload one request may carry.
 *
 * Kimi rejects a request whose total message size exceeds 2 MB with a 400, and
 * the image bytes share that budget with the conversation text, tool schemas,
 * and system prompt — so the bound is deliberately the smaller of the two
 * documented limits rather than the largest body the transport would accept.
 */
export declare const MAX_REQUEST_IMAGE_BYTES = 1500000;
/** Message-body ceiling the service documents for one request. */
export declare const MAX_MESSAGE_BODY_BYTES = 2097152;
/**
 * Body ceiling once a request carries video.
 *
 * The 2 MB figure above is the documented limit for text and images, and it is
 * far too small for video: a single frame-sequence clip dwarfs it. Kimi's own
 * video guidance carries a separate, much larger request budget, so the ceiling
 * is raised only for a request that actually attaches video. A text-only or
 * image-only request keeps the tighter guard, because catching that 400 locally
 * is the whole reason it exists.
 */
export declare const MAX_VIDEO_MESSAGE_BODY_BYTES: number;
/**
 * Base64 video budget for one request.
 *
 * Deliberately below {@link MAX_VIDEO_MESSAGE_BODY_BYTES} so the surrounding
 * JSON envelope, tool schemas and text still fit; the oldest clips are dropped
 * first once the total would exceed it.
 */
export declare const MAX_REQUEST_VIDEO_BYTES: number;
/** Media types both upstream wires accept as inline base64. */
export declare const SUPPORTED_IMAGE_MEDIA_TYPES: Set<string>;
export declare function attachmentLabel(block: Record<string, unknown>): string | undefined;
/**
 * Wire-level base64 payload of each image occurrence one request carries, in the
 * order the request sends them, so index N is the Nth oldest image.
 */
export declare function requestImagePayloadLengths(options: GenerateOptions, images?: ResolvedRequestImages): number[];
/** How many of the oldest occurrences must go to bring the total under `maxBytes`. */
export declare function imagesToOffloadCount(lengths: readonly number[], maxBytes: number): number;
/**
 * Replace the first `count` image occurrences with a visible placeholder,
 * recursing into tool results. Durable history is untouched; only the request
 * about to be sent changes.
 *
 * `images` must be the same resolution {@link requestImagePayloadLengths} was
 * measured with. An image that resolved to `unavailable` is already serialized
 * as a short text placeholder, so dropping it frees no bytes — counting it as
 * replaceable here would shift every later occurrence by one against the
 * measured lengths, and the caller would under-drop for as long as such an
 * image is in the conversation.
 */
export declare function replaceOldestRequestImages(options: GenerateOptions, count: number, images?: ResolvedRequestImages): GenerateOptions;
/**
 * Longest edge any image of this request may keep.
 *
 * Kimi's own client compresses an oversized image down to roughly 2 MB of raw
 * bytes before it sends it, and this route has to fit every image of one request
 * inside a far smaller shared budget. Screening on the long edge rather than on
 * the encoded size is what makes the decision stable: it reads only the
 * attachment's own dimensions, so the same image yields the same target in every
 * later turn and the cached prefix survives.
 */
export declare const REQUEST_IMAGE_MAX_EDGE = 1024;
/**
 * Request-version target for one stored image whose long edge is over the
 * ceiling, or undefined when it fits and is sent as stored.
 *
 * A reference without usable dimensions is sent as stored: there is no basis
 * for choosing a target, and the budget fallback still applies to it.
 */
export declare function requestImageTarget(ref: ImageAttachmentRef, edge?: number): {
    width: number;
    height: number;
    maxPixels: number;
    maxBytes: number;
} | undefined;
export declare function requestImageTargetOrOriginal(ref: ImageAttachmentRef): {
    width: number;
    height: number;
    maxBytes: number;
};
/**
 * Replace the oldest inline images with a text placeholder once one request
 * would carry more than `maxBytes` of base64 image data.
 *
 * The MECHANISM is shared because it is generic: measure the retained
 * occurrences' encoded length, drop oldest-first, leave durable history alone.
 * The BUDGET is not, and it is a parameter for exactly that reason — an
 * image budget is a property of the upstream gateway, and importing one route's
 * number into another refuses that other route's own legal images. The default
 * is Kimi's, so every existing call site is byte-for-byte unchanged; a route
 * with a different ceiling passes its own.
 *
 * Durable history is untouched; only the request about to be sent changes.
 */
export declare function offloadOldestRequestImages(options: GenerateOptions, maxBytes?: number, images?: ResolvedRequestImages): GenerateOptions;
/**
 * A stable identity for one image occurrence.
 *
 * Two occurrences of the SAME picture have to share one identity, and that
 * identity has to survive the turn: a durable attachment keeps its id, and an
 * inline payload keeps its bytes, so hashing the payload names the same
 * picture the same way on every later request.
 *
 * `undefined` for a block that carries no sendable payload: an image that
 * resolved to `unavailable` is serialized as a short text placeholder, so it
 * is not an image on the wire and has nothing to remember.
 */
export declare function requestImageKey(block: Record<string, unknown>, images?: ResolvedRequestImages): string | undefined;
/**
 * Inline base64 bytes one request actually carries.
 *
 * `inlineExcludedKeys` names occurrences serialized as hosted references on
 * this build. Their original resolution still supplies the identity, but the
 * reference—not the base64 payload—is what goes on the wire, so those bytes
 * must not be reported as request image usage.
 */
export declare function requestInlineImageBytes(options: GenerateOptions, images?: ResolvedRequestImages, inlineExcludedKeys?: ReadonlySet<string>): number;
/**
 * The identities of the images one request still carries, each once.
 *
 * The caller compares two of these to learn what a later build gave back: the
 * difference names the images a body-fit pass dropped after the budget pass
 * had already run.
 */
export declare function collectRemainingImageKeys(options: GenerateOptions, images?: ResolvedRequestImages): string[];
/**
 * What one sticky image-budget pass did.
 *
 * The identities travel out because they are the whole point: a picture the
 * budget gave back has to stay gone for the rest of the session, and only the
 * caller can remember that across requests.
 */
export interface StickyImageOffloadResult {
    /** The request to send, with every dropped image replaced. */
    readonly options: GenerateOptions;
    /** Base64 image bytes the request still carries. */
    readonly remainingBytes: number;
    /** How many image occurrences were replaced in this request. */
    readonly droppedCount: number;
    /** Identities this pass dropped, which were not dropped before. */
    readonly newlyDroppedKeys: string[];
    /** Every identity dropped so far, this pass included. */
    readonly allDroppedKeys: Set<string>;
}
/**
 * Offload images against a budget that RECOVERS instead of a budget that resets.
 *
 * WHY THE TWO WATERMARKS. A single ceiling makes the retained prefix depend
 * on the request: two conversations carrying the same images drop a different
 * number of them as one more image arrives, so the prefix the service cached
 * is rewritten on the next turn and the cache is cold again. Native `kimi-cli`
 * therefore keeps a HIGH mark (20 MiB) and a LOW mark (10 MiB): the request
 * is allowed to grow to the high mark, and once it passes it, the oldest
 * images are given back until the request is back under the LOW mark. The gap
 * between the two is the slack that keeps the number of retained images — and
 * therefore the cached prefix — stable across turns.
 *
 * WHY THE DROPS ARE STICKY. The images a request gives back are replaced for
 * the REST of the session: `priorDroppedKeys` carries the identities a
 * previous turn already dropped, and they are replaced again here. A picture
 * that was omitted stays omitted, so the request the service caches stops
 * changing once the session has settled under its low mark.
 *
 * @param options - the request to budget.
 * @param maxBytes - high-water mark; images are untouched below it.
 * @param lowBytes - low-water mark; the trimming stops once the request is back under it.
 * @param images - the resolution the request will be sent with.
 * @param priorDroppedKeys - identities dropped by earlier turns.
 * @param inlineExcludedKeys - identities whose actual wire form is a hosted
 * reference rather than inline bytes. They stay in request order with a zero
 * byte weight; only genuinely inline images consume this budget.
 * @param maxImageBytes - per-image limit when the mapper independently replaces
 * larger images with placeholders. Those images do not consume the total budget.
 */
export declare function offloadRequestImagesWithStickyBudget(options: GenerateOptions, maxBytes?: number, lowBytes?: number, images?: ResolvedRequestImages, priorDroppedKeys?: ReadonlySet<string>, inlineExcludedKeys?: ReadonlySet<string>, maxImageBytes?: number): StickyImageOffloadResult;
/**
 * Whether a request still carries at least one image the mapper can send.
 *
 * A request whose images have all been replaced by placeholders can no longer
 * shrink, which is what separates "drop more images" from "this body is too
 * large for a reason no image budget can fix".
 *
 * DEFINED AS the counter, not as a traversal of its own. The two have to agree
 * by construction: when they did not, {@link collectRequestImagePayloads} saw
 * the images inside a `tool-result` — which is where a `read_image` result
 * or a screenshot lands — while this answer reported that nothing was left to
 * give back, so the body-fit loop refused a request that dropping one image
 * would have fitted. A fifth hand-written recursion would have fixed that one
 * instance; deriving one from the other makes the next drift impossible rather
 * than merely unlikely.
 *
 * `images` must be the same resolution the builder will use. An image that
 * resolved to `unavailable` is serialized as text and therefore is not a
 * sendable image; reporting it as one only spins the loop until it gives up.
 */
export declare function requestHasSendableImage(options: GenerateOptions, images?: ResolvedRequestImages): boolean;
/**
 * Read every durable `{ type: 'image', attachment }` block one request carries.
 * An unreadable image resolves to `unavailable` rather than disappearing, so
 * the model is told the picture is missing instead of answering about a blank.
 *
 * An image whose long edge is over the ceiling is sent as the harness's
 * downscaled request version (see {@link requestImageTarget}). The stored image
 * and durable history do not change, and an image that already fits is sent
 * byte-for-byte as stored.
 *
 * The ceiling is a PARAMETER because it belongs to the upstream route, exactly
 * like the image budget: `edge` defaults to the shared
 * {@link REQUEST_IMAGE_MAX_EDGE}, so every caller that does not name one keeps
 * the ceiling it always had. A route whose own CLI downscales to a different
 * long edge passes its value here and gets the same number in both places that
 * matter — the target it asks the attachment store for AND the check that the
 * version handed back really is that target. Deriving the target from one
 * constant and validating it against another is how a 2000 px request gets
 * discarded as if the store had ignored it.
 *
 * WHY scale instead of drop. `offloadOldestRequestImages` has to drop an image
 * once the request exceeds `MAX_REQUEST_IMAGE_BYTES`, and the number it drops
 * grows with every later image. Each change rewrites the retained prefix, so the
 * prompt cache is invalidated again on the very next turn. Scaling keeps the
 * image COUNT stable, which is what preserves that prefix: a conversation that
 * outgrew the budget once stays inside it instead of breaking the cache every
 * time an image is added.
 */
export declare function resolveRequestImages(options: GenerateOptions, attachments: AttachmentImageReader | undefined, signal?: AbortSignal, edge?: number): Promise<ResolvedRequestImages>;
export declare function unavailableImageText(block: Record<string, unknown>): string;
export interface InlineImage {
    mediaType: string;
    data: string;
}
export declare function imageBlockToInline(block: Record<string, unknown>, images: ResolvedRequestImages): InlineImage | undefined;
//# sourceMappingURL=request-images.d.ts.map