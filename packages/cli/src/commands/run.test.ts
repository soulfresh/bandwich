import { runWithBackground, type BackgroundRun, type BackgroundRunOptions } from './run.ts';

const node = (script: string) => ({ command: process.execPath, args: ['-e', script] });
const FOREVER = 'setInterval(() => {}, 1000);';
const exitAfter = (ms: number, code = 0) => node(`setTimeout(() => process.exit(${code}), ${ms})`);

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Run real processes and collect what would be printed for the background one. */
async function run(over: Partial<BackgroundRun>, options: BackgroundRunOptions = {}) {
  let output = '';
  const exitCode = await runWithBackground(
    {
      setup: [],
      background: { name: 'api', ...node(FOREVER) },
      foreground: exitAfter(300),
      ...over,
    },
    process.cwd(),
    { write: (text) => (output += text), stopTimeoutMs: 5000, ...options },
  );
  return { exitCode, output };
}

describe('runWithBackground', () => {
  test('shows background output from stdout and stderr, whole lines at a time', async () => {
    const script = `process.stdout.write('o'); setTimeout(() => console.log('ne'), 50); console.error('bad'); ${FOREVER}`;
    const { output } = await run({ background: { name: 'api', ...node(script) } });
    expect(output.split('\n').filter(Boolean).sort()).toEqual(['bad', 'one']);
  });

  test.each([
    [true, '1'],
    [false, 'unset'],
  ])('with color %s, FORCE_COLOR is %s for the background command', async (color, expected) => {
    // Jest sets FORCE_COLOR itself when run from a terminal that supports colour.
    const env = { ...process.env };
    delete env.FORCE_COLOR;
    const replaced = jest.replaceProperty(process, 'env', env);
    const script = `console.log(process.env.FORCE_COLOR ?? 'unset'); ${FOREVER}`;
    const { output } = await run({ background: { name: 'api', ...node(script) } }, { color });
    replaced.restore();
    expect(output).toBe(`${expected}\n`);
  });

  test("resolves to the foreground command's exit code", async () => {
    expect((await run({ foreground: exitAfter(50, 3) })).exitCode).toBe(3);
  });

  test('stops the background command and everything it started', async () => {
    const script = `
      const child = require('node:child_process').spawn(process.execPath, ['-e', '${FOREVER}']);
      console.log(process.pid + ' ' + child.pid);
      ${FOREVER}`;
    const { output } = await run({ background: { name: 'api', ...node(script) } });
    const pids = output.match(/\d+/g)!.map(Number);
    expect(pids).toHaveLength(2);
    expect(pids.filter(isRunning)).toEqual([]);
  });

  test('kills a background command that ignores the request to stop', async () => {
    const script = `process.on('SIGTERM', () => {}); console.log(process.pid); ${FOREVER}`;
    const { output } = await run(
      { background: { name: 'api', ...node(script) } },
      { stopTimeoutMs: 200 },
    );
    expect(isRunning(Number(output.match(/\d+/)![0]))).toBe(false);
  });

  test('says so when the background command stops first, and keeps the foreground running', async () => {
    const { exitCode, output } = await run({
      background: { name: 'api', ...exitAfter(0, 2) },
      foreground: exitAfter(600, 4),
    });
    expect(output).toMatch(/\[api\] stopped \(exit code 2\)/);
    expect(exitCode).toBe(4);
  });

  test('starts neither command when a setup step fails', async () => {
    const { exitCode, output } = await run({
      setup: [exitAfter(0, 7)],
      background: { name: 'api', ...node(`console.log('started'); ${FOREVER}`) },
      foreground: exitAfter(300, 1),
    });
    expect(exitCode).toBe(7);
    expect(output).toBe('');
  });
});
