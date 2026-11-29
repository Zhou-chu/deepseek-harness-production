/**
 * The smallest ISO BMFF duration reader this route needs, with no decoder.
 *
 * WHY IT EXISTS. A reference video must be sent to the generation service with
 * its length in seconds beside it (docs/minimax-video-extended-spec.md section
 * 4), and upstream reads that number out of the container itself rather than
 * asking the caller for it - `readIsoBmffDurationSeconds` is the name of the
 * upstream file too. A LOCAL reference video therefore owes the caller no
 * `referenceVideoDurationSeconds` argument: this module supplies it.
 *
 * WHY IT IS NOT AFFMPEG. The number lives in exactly one box, `moov/mvhd`, at a
 * fixed byte offset inside it. Reaching it is an eight-byte header walk, not a
 * demux; pulling in a media toolchain (or a native binding) to read two integers
 * would dwarf the rest of this plugin.
 *
 * THE TWO LAYOUTS, which is the whole reason the walk is written the way it is:
 *
 * | layout        | box order            | what a whole-file read would cost |
 * | ------------- | -------------------- | --------------------------------- |
 * | faststart     | `ftyp moov mdat`     | the moov is near the front         |
 * | ordinary mp4  | `ftyp mdat moov`     | the moov is AFTER tens of megabytes |
 *
 * So the reader NEVER loads the file. It opens a handle, `stat`s the size, and
 * seeks: it reads the eight-byte header of each TOP-LEVEL box only, jumps over a
 * `mdat` by its declared size, and - once it lands on `moov` - reads that box's
 * own child headers the same way until it finds `mvhd`, of which it keeps the
 * last 32 bytes. A 500 MB clip costs a few dozen bytes of I/O.
 *
 * WHAT IT REFUSES, deliberately, instead of guessing:
 *   - a file that is not ISO BMFF at all (a WebM's EBML magic is not a box
 *     header) -> `MINIMAX_VIDEO_NOT_ISO_BMFF`;
 *   - a box header that runs past the end of its container, or a box smaller
 *     than its own header -> `MINIMAX_VIDEO_NOT_ISO_BMFF`;
 *   - an ISO BMFF file with no `moov`, no `mvhd`, or a `mvhd` too short to hold
 *     its own fields -> `MINIMAX_VIDEO_DURATION_UNREADABLE`;
 *   - a `timescale` of zero (the division has no answer) -> the same code;
 *   - `mvhd`'s documented "unknown duration" sentinels (all bits set) -> the
 *     same code, because reporting a made-up length is worse than refusing.
 *
 * Every refusal is an ERROR, never `undefined`: a caller that silently got no
 * duration would send a reference video with no length, or `null`, and neither
 * is a thing the service asked for.
 *
 * @module dsh-chatgpt-subscription/minimax-code/iso-bmff-duration
 */
import { HarnessError } from '@deepseek-ai/dsh-llm';
/**
 * Raised when a file's length cannot be read out of its ISO BMFF container.
 *
 * A `HarnessError` subclass rather than a bare `Error`, so the tool layer can
 * hand its `code` straight to the caller without re-wrapping the message.
 */
export declare class IsoBmffDurationError extends HarnessError {
    constructor(message: string, code: string);
}
/**
 * Read one mp4/mov file's length in seconds, without decoding a frame.
 *
 * The walk, in full:
 *
 * 1. `stat` the file - the size is the only bound needed, and nothing is read
 *    before it is known.
 * 2. From offset 0, read each TOP-LEVEL box header and jump to the next one, so
 *    an `mdat` is skipped by arithmetic rather than by reading it. The first box
 *    must be one of {@link ISO_BMFF_LEADING_BOX_TYPES}, which is where a
 *    non-mp4 file is caught.
 * 3. On `moov`, walk ITS direct children the same way until `mvhd` appears. A
 *    `trak` is skipped by size, exactly like `mdat`.
 * 4. Read the first {@link MVHD_MAX_READ_BYTES} bytes of `mvhd` and divide
 *    `duration` by `timescale`.
 *
 * Both measured layouts work for the same reason: the walk is driven by the
 * sizes the boxes declare, so it does not care whether `moov` came before or
 * after the media data. Faststart files find it on the first or second hop; a
 * camera/encoder file finds it after one seek over the entire `mdat`.
 *
 * @param filePath - absolute path to the file to read.
 * @returns the clip length in seconds, as an exact ratio.
 * @throws IsoBmffDurationError (a `HarnessError`) whenever the length cannot be
 *   established - a missing file, a non-ISO-BMFF file, a truncated box, a
 *   missing `moov`/`mvhd`, an unreadable `mvhd`, or a zero timescale.
 */
export declare function readIsoBmffDurationSeconds(filePath: string): Promise<number>;
//# sourceMappingURL=iso-bmff-duration.d.ts.map