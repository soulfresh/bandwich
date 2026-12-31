import { format, inspect } from 'node:util';
import { blue, red } from './colors.js';
import { createLogger, isLogLevel, type LoggerOptions } from './logger.js';

const methods = ['debug', 'info', 'log', 'warn', 'error'] as const;
type Line = { method: (typeof methods)[number]; text: string };

let lines: Line[];

beforeEach(() => {
  lines = [];
  for (const method of methods) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push({ method, text: format(...args) });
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
    const deep = { a: { b: { c: { d: 'bottom' } } } };
    build().info(deep);
    build({ inspect: (value) => inspect(value, { depth: null }) }).info(deep);
    expect(lines[0]?.text).not.toContain('bottom');
    expect(lines[1]?.text).toContain('bottom');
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

test.each(['pretty', 'json'] as const)('%s output never throws', (format) => {
  const circular: Record<string, unknown> = { big: 1n };
  circular.self = circular;
  const context = () => {
    throw new Error('no context');
  };
  expect(() => build({ format }).info(circular, Symbol('s'), undefined)).not.toThrow();
  expect(() => build({ format, context }).info('hello')).not.toThrow();
});
