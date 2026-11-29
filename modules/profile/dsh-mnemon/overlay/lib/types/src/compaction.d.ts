import { BasicCompactionEngine } from '@deepseek-ai/dsh-compaction-basic';
/** Optional replacement for a preset's Basic compaction provider. */
export default class MnemonCompactionEngine extends BasicCompactionEngine {
    constructor(...[ctx, config]: ConstructorParameters<typeof BasicCompactionEngine>);
    protected summarize(...[input, agent, signal]: Parameters<BasicCompactionEngine['summarize']>): ReturnType<BasicCompactionEngine['summarize']>;
}
