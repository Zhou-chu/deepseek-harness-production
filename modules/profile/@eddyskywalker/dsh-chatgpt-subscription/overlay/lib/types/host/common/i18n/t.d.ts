/**
 * Lookup and interpolation for the Host's own copy.
 *
 * Kept separate from the runtime so a test can ask for any language directly
 * (`translate('ru', …)`) without installing anything.
 * @module dsh-chatgpt-subscription/host/i18n/t
 */
import { type LocaleId } from '../../../shared/i18n-contracts.ts';
import { type HostLocaleKey } from './zh.ts';
/**
 * Copy for one key in one language, with `{name}` placeholders filled.
 *
 * @param locale - Language to answer in.
 * @param key - Key from the Chinese source dictionary.
 * @param params - Values for the placeholders the template declares.
 * @returns The rendered copy; a key missing from a language falls back to Chinese.
 */
export declare function translate(locale: LocaleId, key: HostLocaleKey, params?: Record<string, unknown>): string;
/**
 * Copy for one key in the language currently in force.
 *
 * @param key - Key from the Chinese source dictionary.
 * @param params - Values for the placeholders the template declares.
 * @returns The rendered copy.
 */
export declare function t(key: HostLocaleKey, params?: Record<string, unknown>): string;
/**
 * Fill `{name}` placeholders; an absent parameter leaves its placeholder alone
 * so a mis-wired call is visible rather than silently blank.
 *
 * @param template - Copy carrying placeholders.
 * @param params - Values by placeholder name.
 * @returns The rendered copy.
 */
export declare function interpolate(template: string, params?: Record<string, unknown>): string;
/** Every language a Host dictionary exists for; the pack is complete by type. */
export declare const HOST_LOCALES: readonly LocaleId[];
//# sourceMappingURL=t.d.ts.map