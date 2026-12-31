import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createProgram } from './program.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..');
await createProgram(repoRoot).parseAsync();
