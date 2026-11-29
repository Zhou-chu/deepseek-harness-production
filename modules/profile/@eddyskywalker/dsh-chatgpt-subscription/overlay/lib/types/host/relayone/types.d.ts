export declare const PROVIDER_ID = "relayone";
export declare const PROVIDER_NAME = "RelayOne";
/** Site documentation: https://z1rry.cyou/docs#/overview */
export declare const RELAYONE_ORIGIN = "https://z1rry.cyou";
export declare const RELAYONE_BASE_URL: string;
export declare const RELAYONE_MODELS_URL: string;
export declare const RELAYONE_PRICING_URL: string;
export declare const RELAYONE_CHAT_URL: string;
export declare const RELAYONE_RESPONSES_URL: string;
export declare const RELAYONE_MESSAGES_URL: string;
export declare const RELAYONE_IMAGES_URL: string;
export declare const RELAYONE_IMAGE_EDITS_URL: string;
export declare const RELAYONE_VIDEO_URL: string;
export declare const RELAYONE_TASKS_URL: string;
export declare const RELAYONE_DOCS_URL: string;
export declare const RELAYONE_USER_AGENT = "dsh-chatgpt-subscription (+https://github.com/Aa728848/dsh-chatgpt-subscription)";
export declare const RELAYONE_CATALOG_TTL_MS: number;
export declare const RELAYONE_MAX_REQUEST_IMAGE_BYTES: number;
/** Remove a credential echoed by an upstream error before truncating its public detail. */
export declare function relayOneSafeDetail(value: unknown, apiKey?: string, limit?: number): string;
export declare function relayOneHeaders(apiKey: string, json?: boolean): Record<string, string>;
//# sourceMappingURL=types.d.ts.map