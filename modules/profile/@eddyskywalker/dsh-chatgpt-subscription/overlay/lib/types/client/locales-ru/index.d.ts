/**
 * Russian language pack for this plugin's own settings surface.
 *
 * `@deepseek-ai/dsh-client-locale` has one registration form for a whole
 * namespace-bilingual dictionary (`register(ns, { zh, en })`, both shipped
 * locales required) and a single-locale form for everything a language pack
 * contributes. Russian goes through the second path: the language definition
 * first, then one dictionary per namespace.
 *
 * The declared fallback is `en`, so a key this pack misses reads as English
 * rather than as a raw key name. DSH 0.2.2 ships its own Russian UI locale;
 * this pack remains responsible only for the plugin-owned namespaces below.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
/** Language id of this pack: the value stored as `locale.preference`. */
export declare const RU_LOCALE = "ru";
/**
 * Register the Russian language and every dictionary it covers.
 *
 * The runtime lives in `locale`, which the client plugin already injects, so
 * this cannot be mounted without it.
 *
 * @param ctx - client plugin context owning the locale service.
 */
export declare function installRussianLocale(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map