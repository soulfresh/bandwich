import { styleText } from 'node:util';
import { Command } from 'commander';
import { registerCheck } from './commands/check.ts';
import { registerDb } from './commands/db.ts';
import { registerDev } from './commands/dev.ts';
import { registerGenerate } from './commands/generate.ts';
import { registerTest } from './commands/test.ts';

export function createProgram(repoRoot: string): Command {
  const program = new Command()
    .name('bw')
    .description('Bandwich project CLI: grab a bite!')
    .showHelpAfterError()
    // Commander strips these when stdout is not a colour terminal.
    .configureHelp({
      styleTitle: (s) => styleText('bold', s),
      styleCommandText: (s) => styleText('cyan', s),
      styleSubcommandText: (s) => styleText('cyan', s),
      styleOptionText: (s) => styleText('yellow', s),
      styleArgumentText: (s) => styleText('green', s),
    });
  registerCheck(program, repoRoot);
  registerTest(program, repoRoot);
  registerGenerate(program, repoRoot);
  registerDb(program, repoRoot);
  registerDev(program, repoRoot);
  return program;
}
