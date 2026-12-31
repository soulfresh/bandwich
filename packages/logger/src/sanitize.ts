import { StyledText } from './colors.js';
import { safeString } from './text.js';

/**
 * Names whose values are masked wherever they appear, compared without case,
 * `-` or `_`. The endings also cover names such as `newPassword`.
 */
const SECRET_ENDING = /(password|token|secret|cookie|apikey)$/;
const SECRET_NAMES = new Set([
  'authorization',
  'privatekey',
  'connectionstring',
  'jwt',
  'signedurl',
]);

const ERROR_FIELDS = ['code', 'status', 'constraint', 'table'] as const;

const KNOWN_FIELDS = new Set<string>([
  ...ERROR_FIELDS,
  'name',
  'message',
  'stack',
  'cause',
  'errors',
]);

const MASK = '[redacted]';
const MAX_DEPTH = 8;

function isSecret(key: string): boolean {
  const name = key.toLowerCase().replace(/[-_]/g, '');
  return SECRET_ENDING.test(name) || SECRET_NAMES.has(name);
}

/**
 * The only parts of an error that are ever logged. Errors often carry things
 * nobody chose to log, such as a database client or a Firebase token.
 */
export interface LoggedError {
  name: string;
  message: string;
  stack?: string;
  code?: unknown;
  status?: unknown;
  constraint?: unknown;
  table?: unknown;
  cause?: unknown;
  errors?: unknown[];
  /** The names of other fields that had a value. */
  omitted?: string[];
}

function pickError(error: Error, visit: (value: unknown) => unknown): LoggedError {
  const picked: LoggedError = {
    name: safeString(read(error, 'name')),
    message: safeString(read(error, 'message')),
  };
  const stack = read(error, 'stack');
  if (typeof stack === 'string') picked.stack = stack;
  for (const field of ERROR_FIELDS) {
    const value = read(error, field);
    if (typeof value === 'string' || typeof value === 'number') picked[field] = value;
  }
  const cause = read(error, 'cause');
  if (cause !== undefined) picked.cause = visit(cause);
  if (error instanceof AggregateError) {
    const errors = visit(read(error, 'errors'));
    picked.errors = Array.isArray(errors) ? errors : [errors];
  }
  const omitted = Object.keys(error).filter(
    (key) => !KNOWN_FIELDS.has(key) && read(error, key) !== undefined,
  );
  if (omitted.length > 0) picked.omitted = omitted;
  return picked;
}

/**
 * Copy a value into something safe to log: errors reduced to chosen fields,
 * secrets masked, and only what JSON can hold. The copy is also a snapshot, so
 * later changes to the original do not show up in a browser's console.
 */
export function sanitize(value: unknown): unknown {
  // The objects being copied, from the outermost in, to spot circular ones.
  const parents: object[] = [];

  // A value that cannot be copied is replaced on its own, not the whole line.
  const visit = (current: unknown): unknown => {
    try {
      return copyValue(current);
    } catch {
      return '[Threw]';
    }
  };

  const copyValue = (current: unknown): unknown => {
    if (typeof current === 'bigint') return `${current}n`;
    if (typeof current === 'function') return `[Function ${current.name || 'anonymous'}]`;
    if (typeof current === 'symbol') return current.toString();
    if (typeof current !== 'object' || current === null) return current;
    if (current instanceof StyledText) return current.text;
    if (current instanceof Date) {
      return Number.isNaN(current.getTime()) ? 'Invalid Date' : current.toISOString();
    }
    if (current instanceof URL) return current.href;
    if (ArrayBuffer.isView(current)) {
      return `[${className(current) ?? 'Object'} ${current.byteLength} bytes]`;
    }
    if (parents.includes(current)) return '[Circular]';
    if (parents.length >= MAX_DEPTH) return Array.isArray(current) ? '[Array]' : '[Object]';

    parents.push(current);
    try {
      if (current instanceof Error) return pickError(current, visit);
      if (Array.isArray(current)) return current.map(visit);
      if (current instanceof Set) return [...current].map(visit);
      if (!(current instanceof Map) && Object.keys(current).length === 0) {
        return describeEmpty(current);
      }
      const entries: Iterable<[unknown, unknown]> =
        current instanceof Map
          ? current
          : Object.keys(current).map((key): [string, unknown] => [key, read(current, key)]);
      const copy: Record<string, unknown> = {};
      for (const [key, entry] of entries) {
        const name = safeString(key);
        copy[name] = isSecret(name) ? MASK : visit(entry);
      }
      return copy;
    } finally {
      parents.pop();
    }
  };

  return visit(value);
}

/** An object such as `Headers` keeps its data elsewhere, so `{}` would mislead. */
function describeEmpty(value: object): unknown {
  const name = className(value);
  const isPlain = name === 'Object' || Object.getPrototypeOf(value) === null;
  return isPlain ? {} : `[${name ?? 'Object'}]`;
}

function className(value: object): string | undefined {
  const constructor = read(value, 'constructor');
  const name = typeof constructor === 'function' ? read(constructor, 'name') : undefined;
  return typeof name === 'string' && name !== '' ? name : undefined;
}

function read(target: object, key: string): unknown {
  try {
    return (target as Record<string, unknown>)[key];
  } catch {
    return '[Threw]';
  }
}
