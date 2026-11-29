/**
 * Outbound client identities this route can present.
 *
 * The subscription gateway gates on client identity, and it gates DIFFERENTLY
 * per surface: measured on this route, `CodeBuddyIDE` is rejected by
 * `/v3/config` with 400 `code 12403` ("check ua") and 401'd outright by the
 * international chat endpoint, which is why the CLI identity is what the line
 * ships and has always used.
 *
 * Two more identities exist on the same backend. Both were captured by sibling
 * gateways that reverse-engineered the real clients' requests; this file's
 * version block below names the exact source of every string it sends.
 *
 *   desktop   `WorkBuddy/<app> <appName>/<app> CLI/<cli>`, where `<app>` is
 *             the desktop build, `<appName>` is `WorkBuddy` (domestic) or
 *             `workbuddy-ai` (international) and `<cli>` is the CLI bundled
 *             inside that build
 *             + `X-IDE-Type/Name: WorkBuddy`, `X-IDE-Version`, `X-Agent-Intent: craft`
 *             + `X-Agent-Purpose: conversation`, `X-Agent-Type: main`,
 *             + `X-Agent-Runtime: local-agent` (the 5.9 client names where the
 *               agent runs; the header is absent in 5.8), trace headers
 *   vscode    `VSCode/<ide> WorkBuddy/<product>`
 *             + `X-IDE-Type/Name: VSCode`, `X-IDE-Version`, `X-Product-Version`, `X-Env-ID`
 *   cli       `CLI/2.63.2 CodeBuddy/2.63.2` + no overrides
 *
 * The `cli` literal is kept byte-identical to what this line has always sent,
 * but it is NO LONGER the default: upstream now refuses any agent that is not a
 * `WorkBuddy/<version>` one with error 10085, which is exactly what a bare
 * `CLI/...` agent is. `DEFAULT_OUTBOUND_SETTING` therefore names `workbuddy`,
 * and {@link migrateOutboundSettingDocument} moves a stored pre-marker document
 * across without overriding a choice the user has since made.
 *
 * Quota is NOT per identity: the subscription meters an account × model over a
 * 24h window (429 `code 6004`), so switching identity cannot create allowance.
 * What it can do is give each account a stable, plausible client — the same
 * reason the gateway projects one device per account.
 */
import type { WorkBuddyOutboundProduct, WorkBuddyOutboundSetting } from '../../shared/workbuddy-contracts.ts';
export type { WorkBuddyOutboundProduct, WorkBuddyOutboundSetting };
/** Everything the settings card may offer, in display order. */
export declare const OUTBOUND_PRODUCTS: readonly WorkBuddyOutboundProduct[];
/**
 * Shipped default: the desktop identity.
 *
 * It used to be `cli`, because that literal is what this line measured working
 * first. That is no longer true — upstream refuses any agent that is not a
 * `WorkBuddy/<version>` one with error 10085, and a bare `CLI/...` agent is
 * exactly such a request (see the version block below, which cites the source
 * of both facts). The desktop identity is the shipped one because it is the
 * identity that presents a `WorkBuddy/<version>` agent.
 *
 * A document written while `cli` was the default is moved across ONCE by
 * {@link migrateOutboundSettingDocument}; a choice made after that is never
 * revisited.
 */
export declare const DEFAULT_OUTBOUND_SETTING: WorkBuddyOutboundProduct;
/** Narrow a stored or patched value into a supported preference. */
export declare function normalizeOutboundSetting(value: unknown): WorkBuddyOutboundSetting;
/**
 * Which identity one account uses.
 *
 * `auto` assigns by hashing the account key, so an account keeps the same
 * client for its whole life — the one property that matters for a device
 * fingerprint — while a pool as a whole spreads over the available clients.
 */
export declare function resolveOutboundProduct(setting: WorkBuddyOutboundSetting, accountKey: string): WorkBuddyOutboundProduct;
/**
 * A stable pseudo-device id for one account.
 *
 * Same derivation as the measured clients (`derive_id`: md5 of `salt:uid`
 * reshaped into a UUID), so the value is a well-formed v4-shaped machine id
 * that never changes for an account and never collides between accounts. A
 * per-PROCESS id would be worse than none here: it would present every account
 * in the pool as the same machine.
 */
export declare function deriveMachineId(uid: string): string;
/** Identity-specific headers and user agent for one request. */
export interface OutboundIdentity {
    product: WorkBuddyOutboundProduct;
    userAgent: string;
    /** Extra or overriding headers; `conversation` supplies the ids already minted. */
    headers(conversation: Readonly<Record<string, string>>): Record<string, string>;
}
/** Resolve the identity block for one product on one region. */
export declare function outboundIdentity(product: WorkBuddyOutboundProduct, region: 'cn' | 'intl', uid: string): OutboundIdentity;
/**
 * Version of the outbound-identity semantics one settings document carries.
 *
 * 1 (never written as a number) = the era whose shipped default was `cli`. That
 *   era wrote `cli` into a document as soon as it normalised an unset
 *   preference, so a stored `cli` from it cannot be told apart from "untouched".
 * 2 = the desktop default.
 *
 * A document with no marker is version 1 — that direction is load-bearing. A
 * register-backed scope whose schema defaulted the marker to the CURRENT version
 * would declare every stale document already migrated, which is the same
 * upgrade-breaks-everyone bug reached through the other storage path.
 */
export declare const OUTBOUND_IDENTITY_VERSION = 2;
/** What an absent marker means. Deliberately not the current version. */
export declare const LEGACY_OUTBOUND_IDENTITY_VERSION = 1;
/** One stored preference, as {@link migrateOutboundSettingDocument} reads it. */
export interface OutboundSettingDocument {
    /** The stored preference, in whatever shape the document holds it. */
    outboundIdentity?: unknown;
    /** The marker; absent on a pre-marker document. */
    outboundIdentityVersion?: unknown;
}
/** What a caller must use, and whether it must write the document back. */
export interface MigratedOutboundSetting {
    /** The identity this host is to present. */
    outboundIdentity: WorkBuddyOutboundSetting;
    /** Marker the document carries after this read. */
    outboundIdentityVersion: number;
    /** Whether the caller must persist the document (marker and/or new value). */
    migrated: boolean;
}
/**
 * Read one stored outbound preference, migrating the pre-marker default once.
 *
 * The rule, and the reason for each half:
 *
 * - `marker >= 2`: this document has been through the migration. Whatever it
 *   holds is a choice now — `cli` included, which a deployment may pin on
 *   purpose — so the value is returned untouched and nothing is written.
 * - no marker and a stored `cli`: the era's default, indistinguishable from a
 *   deliberate one, and a value upstream now refuses (10085). It becomes
 *   {@link DEFAULT_OUTBOUND_SETTING} and the marker is stamped. The stamp is
 *   what makes this idempotent AND what stops a genuine `cli` pinned AFTER the
 *   migration from being flipped on the next read.
 * - no marker and any other value (`auto`/`workbuddy`/`vscode`): a real user
 *   setting, kept as-is; only the marker is stamped, so a later upgrade never
 *   re-decides it.
 *
 * An unparseable stored value normalises to the shipped default, exactly as an
 * absent one does, and is stamped: garbage is not a preference.
 */
export declare function migrateOutboundSettingDocument(document: OutboundSettingDocument): MigratedOutboundSetting;
//# sourceMappingURL=outbound-identity.d.ts.map