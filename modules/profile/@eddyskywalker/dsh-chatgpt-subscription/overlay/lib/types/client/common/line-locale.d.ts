import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client';
/**
 * Hand the client locale runtime to this module.
 *
 * Called once from the plugin entry, before any card mounts. Rendering without
 * it (unit tests that mount a card bare) keeps the dictionary's own values,
 * which is what those tests assert against.
 *
 * @param locale - the plugin context's locale runtime.
 */
export declare function installLineLocale(locale: LocaleRuntime): void;
/**
 * Dictionary-shaped view of one namespace, resolved through the active locale.
 *
 * @param ns - the namespace the card registered its dictionaries under.
 * @param fallback - the card's own `zh` dictionary: source of the key set and
 * of the value used when no locale service is installed.
 * @returns the same key shape as `fallback`, with values read at render time.
 */
export declare function useLineDict<D extends Record<string, string>>(ns: string, fallback: D): D;
//# sourceMappingURL=line-locale.d.ts.map