/**
 * The line's self-check: one command that answers "why is this line not working?"
 *
 * Every other diagnostic in this repository is either a unit test (needs a
 * checkout) or a route (needs a running host and a browser). Neither helps the
 * person who just installed the plugin and sees no models. This module runs the
 * same probes the adapter runs, in the same order, and prints one line per stage:
 * executable, protocol, sign-in, catalogue, and (when a session is available) one
 * real prompt.
 *
 * It is deliberately a pure function over injected probes so it can be tested
 * without a live agent, and it never prints a credential or a raw protocol frame.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/doctor
 */
import type { AcpLaunch } from './adapter.ts';
import type { AcpClient } from './acp-client.ts';
import type { AntigravityAcpModelDto } from '../../shared/antigravity-acp-contracts.ts';
/** One stage's outcome. */
export interface DoctorStep {
    /** Stable stage id, e.g. `binary`, `protocol`, `auth`, `catalog`, `prompt`. */
    id: string;
    ok: boolean;
    /** One line a human can act on. */
    detail: string;
}
/** Everything the check needs, injected. */
export interface DoctorProbes {
    resolveBinary(): Promise<{
        path?: string;
        version?: string;
        kind?: string;
        error?: string;
    }>;
    resolveLaunch(): Promise<AcpLaunch>;
    spawnClient(launch: AcpLaunch): AcpClient;
    readCatalog(client: AcpClient): Promise<{
        models: AntigravityAcpModelDto[];
        tier?: {
            id: string;
            name: string;
        };
    }>;
    probeAuth(client: AcpClient): Promise<{
        authenticated: boolean;
        tier?: {
            id: string;
            name: string;
        };
    }>;
    /** Optional: run one real prompt and return the assistant text. */
    probePrompt?(client: AcpClient, model: string): Promise<string>;
}
/** Result of one full self-check. */
export interface DoctorReport {
    ok: boolean;
    steps: DoctorStep[];
}
/**
 * Run every stage, in order, stopping where the next stage would be meaningless.
 *
 * @param probes - The line's own probes.
 * @returns One step per stage plus an overall verdict.
 */
export declare function runDoctor(probes: DoctorProbes): Promise<DoctorReport>;
/**
 * Render one report as the lines a CLI prints.
 *
 * @param report - The report from {@link runDoctor}.
 * @returns One line per stage, plus a verdict line.
 */
export declare function formatDoctorReport(report: DoctorReport): string[];
//# sourceMappingURL=doctor.d.ts.map