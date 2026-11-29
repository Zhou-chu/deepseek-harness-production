import { readFile } from 'node:fs/promises';
import { inspectProject } from './workbench.mjs';
const args=process.argv.slice(2);
if(args.length>1)throw new Error('Usage: node lib/doctor.mjs [pcb-project.json]');
const project=args[0]?JSON.parse(await readFile(args[0],'utf8')):{};
console.log(JSON.stringify(await inspectProject(project),null,2));
