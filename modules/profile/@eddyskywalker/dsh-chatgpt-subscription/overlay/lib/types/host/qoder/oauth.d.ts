/**
 * Qoder（订阅）线路的登录：浏览器设备流（仅全球区）+ PAT 兑换 + 令牌刷新。
 *
 * 协议逐字来源：
 *
 * - 设备流（PKCE 风格 challenge/verifier + nonce 轮询，**不开本地回调端口**）：
 *   qodercli2api \`docs/oauth.md\` §2（官方 CLI v1.1.34 的 frozen fixtures 互操作基线），
 *   与 pi-provider \`src/auth/login.ts\`（live 验证）互相印证；
 * - PAT 兑换：docs.qoder.com/cli/authentication（官方文档）+ pi-provider \`src/auth/pat.ts\`；
 * - 刷新：pi-provider \`src/auth/oauth.ts\` \`refreshQoderTokenForMode\`（live 验证）。
 *
 * 与 step-code 的 oauth.ts 同构的部分（流程状态机外壳：flow / controller /
 * getXxxLoginStatus / resetXxxLogin / takeXxxLoginCredential）是因为设置卡片跟随的是
 * 同一组四个入口；与它的**差异**（凭据会过期、可刷新）全部集中在
 * {@link refreshQoderCredential} 与凭据装配段。
 *
 * 凭据形状由 token-store.ts 的 \`QoderCredentials\` 定义；本文件只负责「把一次登录
 * 变成一份凭据」，不持有凭据存储。
 */
import type { QoderLoginFlowStatus, QoderRegion } from '../../shared/qoder-contracts.ts';
import { type QoderRequestOptions } from './client.ts';
import { type QoderCredentials } from './token-store.ts';
/**
 * PKCE 风格参数。
 *
 * - verifier：43..128 字符（A-Z a-z 0-9 -._~）——32 字节 base64url 正好 43 字符；
 * - challenge：base64url_nopad(SHA256(verifier))；
 * - nonce：random UUID；
 * - machineId：36 字符 UUID（本机既有那把就用那把，见 cosy.ts 的读取顺序）。
 */
export declare function createQoderDeviceParams(env?: NodeJS.ProcessEnv): {
    verifier: string;
    challenge: string;
    nonce: string;
    machineId: string;
};
/**
 * 授权页 URL（host 拼，卡片打开）。
 *
 * 逐字 docs/oauth.md §2.1 的参数表（challenge / challenge_method=S256 / nonce /
 * machine_id / client_id=官方 CLI 的固定值）。没有 scope、redirect URI 或本地回调。
 */
export declare function qoderDeviceAuthorizeUrl(params: {
    challenge: string;
    nonce: string;
    machineId: string;
}): string;
/** 一次轮询的三种结果。 */
export type QoderDevicePoll = {
    readonly state: 'pending';
} | {
    readonly state: 'ready';
    readonly token: string;
    readonly userId: string | null;
    readonly refreshToken: string | null;
    readonly expiresAt: number;
} | {
    readonly state: 'failed';
    readonly reason: string;
};
/**
 * GET {openapi}/api/v1/deviceToken/poll?nonce=…&verifier=…&challenge_method=S256。
 *
 * 逐字 docs/oauth.md §2.2 与 pi-provider \`login.ts\` 的状态语义：
 *
 * - 404 / 202 = pending（用户还没在浏览器里确认）；
 * - 200 = 取 token（**缺 token 的 200 立即失败**——看形状，不只看状态码）；
 * - 其余非 2xx = 立即失败；
 * - transport 错误由外层轮询循环按间隔重试（到截止为止），不在这里判死。
 */
export declare function pollQoderDeviceToken(params: {
    nonce: string;
    verifier: string;
}, options?: QoderRequestOptions): Promise<QoderDevicePoll>;
/**
 * 设备流轮询结果 → 落盘凭据。
 *
 * userinfo 是 best-effort 的补齐（uid 缺失会让 CN 拒成 105；全球区的设备流
 * 轮询自己带 \`user_id\`），补齐失败不使登录失败（docs/oauth.md §2：
 * enrichment 失败不使登录失败）。
 */
export declare function qoderCredentialsFromDevicePoll(ready: {
    token: string;
    userId: string | null;
    refreshToken: string | null;
    expiresAt: number;
}, machineId: string, options?: QoderRequestOptions): Promise<QoderCredentials>;
/**
 * PAT → 落盘凭据。
 *
 * 兑换 + userinfo 补齐；**PAT 本体留在凭据里**（host-only），因为 PAT 的「刷新」
 * 就是拿它重新兑换一把 job token（pi-provider 把 PAT 编进 refresh 字段，
 * 本线路把它放进一个具名字段——同一件事，更好读）。
 *
 * ---------------------------------------------------------------------------
 * 自动补认区域
 * ---------------------------------------------------------------------------
 * 区域是**凭据的属性**，但 PAT 字符串本身不自述区域，而卡片上的区域选择器默认停在
 * 全球区。中国站的 PAT 拿去全球区端点兑换，上游回的是 400 `BadRequest`——没有
 * 任何一句说明「你打错了区」，用户看到的只有一串 requestId。这一步因此不是
 * 「多试一次」，而是**把选错区域的这个必然失败翻译成一次成功的登录**。
 *
 * 只在明确的 token 被拒状态下换区（{@link qoderPatRejectionStatus}）：HTTP 429、
 * 5xx、网络错误都不换——那些是瞬时故障，换区重发只会把一个可重试的问题变成两次
 * 打上游。首次命中的区域写进凭据，之后刷新照它走。
 */
export declare function qoderCredentialsFromPat(personalToken: string, region: QoderRegion, options?: QoderRequestOptions): Promise<QoderCredentials>;
/**
 * 刷新一份凭据（号池 refresh 钩子的实现）。
 *
 * 两条路径（凭据的 origin 决定）：
 *
 * - **PAT**：拿存下的 PAT 重新兑换（pi-provider 的 isPatRefresh 路径同一做法）；
 * - **其余**：\`refreshToken\` 走 center 刷新端点；没有 refreshToken 的凭据
 *   无法刷新，抛出明确的错误（号池据此把账号标成需要重新登录）。
 *
 * 失败带上 \`status\`（有 HTTP 状态时），号池据此分类「这个账号要重登」还是
 * 「瞬时故障，别判死」。
 *
 * PAT 分支走的是 {@link qoderCredentialsFromPat}，因此**也和首次登录一样会补认区域**：
 * 一份区域记错了的旧凭据，会在下一次刷新时自己搬到真正认它的那一区（区域本来就是
 * 凭据的属性，而 PAT 是唯一能问出它归属的原料）。这是修好「区域选错 → 永远 400」
 * 的第二半——只修首次登录的话，落盘里已有的错区账号会一直刷不上。
 */
export declare function refreshQoderCredential(credentials: QoderCredentials, fetchFn?: typeof fetch): Promise<QoderCredentials>;
/** 卡片轮询的状态切片。返回副本，调用方改不到内部状态。 */
export declare function getQoderLoginStatus(): QoderLoginFlowStatus;
/** 取消进行中的流程并回到 idle（设置卡片的「取消」）。 */
export declare function resetQoderLogin(): void;
/** 看看有没有一份已经拿到、还没被取走的凭据（纯内存读）。 */
export declare function peekQoderLoginCredential(): QoderCredentials | null;
/** 取走那份凭据并清空（同一份凭据只该被落盘一次）。 */
export declare function takeQoderLoginCredential(): QoderCredentials | null;
export interface QoderLoginOptions {
    /** 测试缝。默认 fetch。 */
    fetchFn?: typeof fetch;
    env?: NodeJS.ProcessEnv;
    /** 完成的登录写到哪里（接入层传号池的保存函数）。 */
    onSave?: (credential: QoderCredentials) => Promise<unknown>;
    /** 本地总时限；缺省 10 分钟，可由 QODER_LOGIN_TIMEOUT_MS 覆盖。 */
    timeoutMs?: number;
}
/**
 * 开始一次浏览器设备流登录（**仅全球区**；CN 没有设备流，走 PAT 或 adopt）。
 *
 * 流程跑在 host 上（controller + flow），设置卡片只跟随 getQoderLoginStatus——
 * 与其余各线路的登录面同构。轮询节奏 2 秒一次，总超时取本地总时限
 * （服务端对 verifier 的硬截止由 404→failed 的翻转表达）。
 */
export declare function beginQoderLogin(region: QoderRegion, options?: QoderLoginOptions): Promise<QoderLoginFlowStatus>;
//# sourceMappingURL=oauth.d.ts.map