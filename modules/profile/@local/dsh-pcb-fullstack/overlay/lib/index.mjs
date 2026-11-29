import * as skillFilesystem from '@deepseek-ai/dsh-skill-filesystem';
import { fileURLToPath } from 'node:url';

export const name = 'pcb-fullstack-context';
export const inject = ['skills'];
export function apply(ctx) {
  ctx.plugin(skillFilesystem, {
    providerName: 'pcb-fullstack',
    includeDefaultRoots: false,
    bundledSkillDir: fileURLToPath(new URL('../skills/', import.meta.url)),
  });
}
