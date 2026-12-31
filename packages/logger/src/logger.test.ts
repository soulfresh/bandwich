import { format, inspect } from 'node:util';
import { blue, red } from './colors.js';
import { createLogger, isLogLevel, type LoggerOptions } from './logger.js';

const methods = ['debug', 'info', 'log', 'warn', 'error'] as const;
/** What the console was given, and how Node would print it. */
type Line = { method: (typeof methods)[number]; args: unknown[]; text: string };

let lines: Line[];

beforeEach(() => {
  lines = [];
  for (const method of methods) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push({ method, args, text: format(...args) });
    });
  }
});

afterEach(() => {
  jest.restoreAllMocks();
});

const build = (options: Partial<LoggerOptions> = {}) =>
  createLogger({ level: 'debug', format: 'pretty', colors: false, ...options });
const json = () => lines.map(({ text }) => JSON.parse(text) as Record<string, unknown>);

const ESC = '\x1b';

describe('levels', () => {
  test('logs its own level and more severe ones', () => {
    const logger = build({ level: 'warn' });
    logger.debug('one');
    logger.info('two');
    logger.warn('three');
    logger.error('four');
    expect(lines).toHaveLength(2);
  });

  test('can be changed later, and silent logs nothing', () => {
    const logger = build({ level: 'silent' });
    logger.error('hidden');
    expect(lines).toEqual([]);

    logger.level = 'debug';
    logger.debug('shown');
    expect(lines).toHaveLength(1);
  });

  test('does not read the context for a line that is not logged', () => {
    const context = jest.fn(() => ({}));
    build({ level: 'error', context }).info('hidden');
    expect(context).not.toHaveBeenCalled();
  });

  test('recognises level names', () => {
    expect(isLogLevel('debug')).toBe(true);
    expect(isLogLevel('verbose')).toBe(false);
    expect(isLogLevel(undefined)).toBe(false);
  });
});

describe('pretty output', () => {
  test('keeps objects between the coloured text, in order', () => {
    build({ colors: true }).info(red('before'), { id: 7 }, blue('after'));
    expect(lines[0]?.text).toMatch(/\[31mbefore.*id: .*7.*\[34mafter/s);
  });

  test('keeps an object that comes first in its place', () => {
    build().info({ id: 7 }, 'after');
    expect(lines[0]?.text).toMatch(/id: 7.*after/s);
  });

  test.each([
    ['debug', 90],
    ['info', 34],
    ['warn', 33],
    ['error', 31],
  ] as const)('shows %s by the colour of the time, without the word', (level, code) => {
    build({ colors: true })[level]('hello');
    expect(lines[0]?.text).toMatch(
      new RegExp(`^${ESC}\\[${code}m\\d\\d:\\d\\d:\\d\\d${ESC}\\[39m hello$`),
    );
  });

  test('names the level when colours are off, as nothing else would show it', () => {
    build().warn('hello');
    expect(lines[0]?.text).toMatch(/^\d\d:\d\d:\d\d WARN hello$/);
  });

  test('has no colour codes when colours are off', () => {
    build().info(red('before'), { id: 7 }, new Error('failed'));
    expect(lines[0]?.text).toContain('before');
    expect(lines[0]?.text).not.toContain(ESC);
  });

  test('uses the console method of the same name, so browsers can filter by level', () => {
    const logger = build();
    logger.debug('a');
    logger.info('b');
    logger.warn('c');
    logger.error('d');
    expect(lines.map(({ method }) => method)).toEqual(['debug', 'info', 'warn', 'error']);
  });

  test('shows the stack and the chosen fields of an error, and nothing else', () => {
    const error = Object.assign(new Error('duplicate key'), {
      code: '23505',
      detail: 'Secret Song',
    });
    build().error('Insert failed', error);
    expect(lines[0]?.text).toMatch(/Insert failed Error: duplicate key\n\s+at .*"code":"23505"/s);
    expect(lines[0]?.text).not.toContain('Secret Song');
  });

  test('shows the errors behind an error with readable stacks', () => {
    const cause = Object.assign(new Error('no network'), { code: 'ENOTFOUND' });
    build().error(new AggregateError([new Error('first')], 'outer', { cause }));
    expect(lines[0]?.text).toMatch(
      /outer\n.*\nCaused by: Error: no network\n\s+at .*"code":"ENOTFOUND".*\nContains: Error: first\n\s+at /s,
    );
  });

  test('uses inspect for objects when it is given', () => {
    build({ inspect: (value) => `<${Object.keys(value).join()}>` }).info('found', { id: 7 });
    expect(lines[0]?.text).toMatch(/INFO found <id>$/);
  });

  test('does not treat a percent sign in a message as a format code', () => {
    build().info('100%d', 'done %s', 7);
    expect(lines[0]?.text).toMatch(/INFO 100%d done %s 7$/);
  });

  test('ends with the context', () => {
    build({ context: () => ({ requestId: 'r1' }) }).info('hello');
    expect(lines[0]?.text).toMatch(/INFO hello requestId=r1$/);
  });
});

// Consoles disagree about format codes, so these check exactly what they are given.
describe('what the console is given', () => {
  const time = expect.stringMatching(/^\d\d:\d\d:\d\d INFO /);
  const afterLabel = (index = 0) => {
    expect(lines[index]?.args[0]).toEqual(time);
    return String(lines[index]?.args[0]).slice('00:00:00 INFO '.length);
  };

  test('is one string when inspect is given', () => {
    const compact = (value: object) => inspect(value, { breakLength: Infinity });
    build({ inspect: compact }).info('100%d %%', { id: 7 }, 8, undefined, 'after');
    expect(lines[0]?.args).toHaveLength(1);
    expect(afterLabel()).toBe('100%d %% { id: 7 } 8 undefined after');
  });

  test('is one unchanged string when there are no objects', () => {
    build({ context: () => ({ requestId: 'r1' }) }).info('100%d %%', 7, null, undefined);
    expect(lines[0]?.args).toHaveLength(1);
    expect(afterLabel()).toBe('100%d %% 7 null undefined requestId=r1');
  });

  test('is one string for an error', () => {
    build().info('Failed:', new Error('100%d'));
    expect(lines[0]?.args).toHaveLength(1);
    expect(afterLabel()).toMatch(/^Failed: Error: 100%d\n\s+at /);
  });

  test('is a format string and the objects otherwise, so they can be expanded', () => {
    build().info('100%d', { id: 7 }, 8, [9], '%% done');
    expect(lines[0]?.args.slice(1)).toEqual([{ id: 7 }, [9]]);
    expect(afterLabel()).toBe('100%%d %o 8 %o %%%% done');
  });

  test('has the colours on both sides of an object in the format string', () => {
    const logger = build({ colors: true, context: () => ({ requestId: 'r1' }) });
    logger.info(red('50%'), { id: 7 }, blue('after'));
    const context = `${ESC}[90mrequestId=r1${ESC}[39m`;
    expect(lines[0]?.args).toEqual([
      expect.stringContaining(`${ESC}[31m50%%${ESC}[39m %o ${ESC}[34mafter${ESC}[39m ${context}`),
      { id: 7 },
    ]);
  });
});

describe('JSON output', () => {
  test('writes one plain line with the values joined into the message', () => {
    const logger = build({ format: 'json', colors: true, context: () => ({ requestId: 'r1' }) });
    logger.warn(red('Not found:'), { id: 7, password: 'hunter2' }, 'retrying\nnow');

    expect(lines[0]?.text).not.toContain('\n');
    expect(json()).toEqual([
      {
        severity: 'WARNING',
        message: 'Not found: {"id":7,"password":"[redacted]"} retrying\nnow',
        time: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
        requestId: 'r1',
      },
    ]);
  });

  test('adds the chosen fields of an error', () => {
    const error = Object.assign(new Error('duplicate key'), {
      code: '23505',
      detail: 'Secret Song',
    });
    build({ format: 'json' }).error('Insert failed:', error);
    expect(json()).toEqual([
      {
        severity: 'ERROR',
        message: 'Insert failed: duplicate key',
        time: expect.any(String),
        error: {
          name: 'Error',
          message: 'duplicate key',
          stack: expect.any(String),
          code: '23505',
          omitted: ['detail'],
        },
      },
    ]);
  });
});

test('JSON output keeps every error in a call', () => {
  const second = Object.assign(new Error('second'), { code: 'E2', detail: 'Secret Song' });
  build({ format: 'json' }).error(new Error('first'), 'then', second, new Error('third'));
  expect(json()).toEqual([
    expect.objectContaining({
      message: 'first then second third',
      error: expect.objectContaining({ message: 'first' }),
      errors: [
        {
          name: 'Error',
          message: 'second',
          code: 'E2',
          stack: expect.any(String),
          omitted: ['detail'],
        },
        expect.objectContaining({ message: 'third' }),
      ],
    }),
  ]);
});

test.each(['pretty', 'json'] as const)('one bad value does not lose a %s line', (format) => {
  const error = Object.defineProperty(new Error('lost'), 'message', {
    get() {
      throw new Error('no');
    },
  });
  const badErrors = Object.assign(new AggregateError([], 'both failed'), { errors: 7 });
  const map = new Map([[Object.create(null), 1]]);
  const context = () => ({ requestId: 'r1', odd: { toString: 1, valueOf: 1 } });

  build({ format, context }).error('before', error, badErrors, map, 'after');
  expect(lines).toHaveLength(1);
  expect(lines[0]?.text).toMatch(/before.*\[Threw\].*both failed.*\[Unprintable\].*after/s);
  expect(lines[0]?.text).toContain('r1');
});

test('does not throw when the failure itself has no text', () => {
  const context = () => {
    throw Object.create(null);
  };
  expect(() => build({ context }).info('hello')).not.toThrow();
  expect(lines[0]?.text).toContain('Could not write a log line');
});

test.each(['pretty', 'json'] as const)('%s output never throws', (format) => {
  const circular: Record<string, unknown> = { big: 1n };
  circular.self = circular;
  const context = () => {
    throw new Error('no context');
  };
  expect(() => build({ format }).info(circular, Symbol('s'), undefined)).not.toThrow();
  expect(() => build({ format, context }).info('hello')).not.toThrow();
});

describe('extend', () => {
  test('starts every line with a coloured prefix', () => {
    const auth = build({ colors: true }).extend('auth', 'magenta');
    auth.info('Signed in');
    expect(lines[0]?.text).toMatch(/\[35m\[auth\].*Signed in/);
  });

  test('keeps the prefix when colours are off, and leaves the parent without one', () => {
    const logger = build();
    logger.extend('auth', 'magenta').info('child');
    logger.info('parent');
    expect(lines[0]?.text).toMatch(/INFO \[auth\] child$/);
    expect(lines[1]?.text).toMatch(/INFO parent$/);
  });

  test('can be nested', () => {
    build().extend('auth', 'magenta').extend('firebase', 'cyan').info('hello');
    expect(lines[0]?.text).toMatch(/INFO \[auth\] \[firebase\] hello$/);
  });

  test("follows the main logger's level, even when it changes later", () => {
    const logger = build();
    const child = logger.extend('auth', 'magenta').extend('firebase', 'cyan');

    logger.level = 'silent';
    child.error('hidden');
    expect(lines).toEqual([]);

    logger.level = 'debug';
    child.debug('shown');
    expect(lines).toHaveLength(1);
  });

  test('is a field of its own in JSON, beside the context', () => {
    const logger = build({ format: 'json', context: () => ({ requestId: 'r1' }) });
    logger.extend('auth', 'magenta').extend('firebase', 'cyan').info('hello');
    logger.info('parent');
    expect(json()[0]).toMatchObject({
      message: 'hello',
      scope: 'auth:firebase',
      requestId: 'r1',
    });
    expect(json()[1]).not.toHaveProperty('scope');
  });
});
