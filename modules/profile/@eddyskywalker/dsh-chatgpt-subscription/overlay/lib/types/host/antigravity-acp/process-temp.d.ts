export interface AcpProcessTemp {
    /** Private directory passed through TMP, TEMP and TMPDIR. */
    directory: string;
    /** Credential-scrubbed environment containing the isolated temp overrides. */
    environment: NodeJS.ProcessEnv;
    /** Remove the run directory only when it is empty; never remove its contents. */
    release(): void;
}
/** Create one launch's temporary directory beneath DSH's ACP process cache. */
export declare function createAcpProcessTemp(tempRoot?: string): AcpProcessTemp;
//# sourceMappingURL=process-temp.d.ts.map