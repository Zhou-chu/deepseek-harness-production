/**
 * Publish the browser's resolved language to the Host.
 *
 * The Host cannot see the browser: the active language is resolved on this side
 * (an explicit preference, else the browser's own languages) and exists only in
 * the locale runtime. Everything the Host says on its own — a provider name in
 * the model picker, a quota failure, a progress update — is composed far from
 * here, so the resolved value is mirrored once on install and again on every
 * switch.
 *
 * A failed mirror is silent on purpose: an older harness without the route, or
 * a Host that is restarting, must not break a settings page that otherwise
 * renders fine in the default language.
 * @module dsh-chatgpt-subscription/client/host-locale-mirror
 */
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client';
/**
 * Mirror the active locale into the Host, now and on every later switch.
 *
 * @param locale - The plugin context's locale runtime, when the harness has one.
 * @returns Teardown for the subscription; a no-op when there is no runtime.
 */
export declare function installHostLocaleMirror(locale: LocaleRuntime | undefined): () => void;
//# sourceMappingURL=host-locale-mirror.d.ts.map