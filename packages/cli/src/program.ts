import { styleText } from 'node:util';
import { Command } from 'commander';
import { registerTest } from './commands/test.ts';

export function createProgram(repoRoot: string): Command {
  const program = new Command()
    .name('bw')
    .description('Bandwich project CLI: the common tasks, in one discoverable place.')
    .showHelpAfterError()
    // Commander strips these when stdout is not a colour terminal.
    .configureHelp({
      styleTitle: (s) => styleText('bold', s),
      styleCommandText: (s) => styleText('cyan', s),
      styleSubcommandText: (s) => styleText('cyan', s),
      styleOptionText: (s) => styleText('yellow', s),
      styleArgumentText: (s) => styleText('green', s),
    });
  registerTest(program, repoRoot);
  return program;
}
