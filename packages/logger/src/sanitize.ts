import { StyledText } from './colors.js';

/** Masked wherever they appear, compared without case, `-` or `_`. */
const SECRET_KEYS = new Set([
  'password',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'setcookie',
  'secret',
  'apikey',
  'privatekey',
  'connectionstring',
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

const isSecret = (key: string) => SECRET_KEYS.has(key.toLowerCase().replace(/[-_]/g, ''));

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
  const picked: LoggedError = { name: error.name, message: error.message };
  if (typeof error.stack === 'string') picked.stack = error.stack;
  for (const field of ERROR_FIELDS) {
    const value = (error as unknown as Record<string, unknown>)[field];
    if (typeof value === 'string' || typeof value === 'number') picked[field] = value;
  }
  if (error.cause !== undefined) picked.cause = visit(error.cause);
  if (error instanceof AggregateError) picked.errors = error.errors.map(visit);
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

  const visit = (current: unknown): unknown => {
    if (typeof current === 'bigint') return `${current}n`;
    if (typeof current === 'function') return `[Function ${current.name || 'anonymous'}]`;
    if (typeof current === 'symbol') return current.toString();
    if (typeof current !== 'object' || current === null) return current;
    if (current instanceof StyledText) return current.text;
    if (current instanceof Date) {
      return Number.isNaN(current.getTime()) ? 'Invalid Date' : current.toISOString();
    }
    if (current instanceof URL) return current.href;
    if (parents.includes(current)) return '[Circular]';
    if (parents.length >= MAX_DEPTH) return Array.isArray(current) ? '[Array]' : '[Object]';

    parents.push(current);
    try {
      if (current instanceof Error) return pickError(current, visit);
      if (Array.isArray(current)) return current.map(visit);
      if (current instanceof Set) return [...current].map(visit);
      const entries: Iterable<[unknown, unknown]> =
        current instanceof Map
          ? current
          : Object.keys(current).map((key): [string, unknown] => [key, read(current, key)]);
      const copy: Record<string, unknown> = {};
      for (const [key, entry] of entries) {
        const name = String(key);
        copy[name] = isSecret(name) ? MASK : visit(entry);
      }
      return copy;
    } finally {
      parents.pop();
    }
  };

  return visit(value);
}

function read(target: object, key: string): unknown {
  try {
    return (target as Record<string, unknown>)[key];
  } catch {
    return '[Threw]';
  }
}
