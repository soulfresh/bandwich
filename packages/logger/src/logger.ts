import { blue, colorsByName, gray, red, StyledText, yellow, type ColorName } from './colors.js';
import { sanitize, type LoggedError } from './sanitize.js';
import { safeString } from './text.js';

const LEVELS = ['silent', 'error', 'warn', 'info', 'debug'] as const;

export type LogLevel = (typeof LEVELS)[number];
export type LogFormat = 'pretty' | 'json';

export function isLogLevel(value: unknown): value is LogLevel {
  return LEVELS.includes(value as LogLevel);
}

export interface LoggerOptions {
  level: LogLevel;
  format: LogFormat;
  /** Whether pretty output is coloured. JSON never is. */
  colors: boolean;
  /** Fields to add to every line, read each time a line is logged. */
  context?: () => Record<string, unknown> | undefined;
  /**
   * Turns an object into text, so that a pretty line reaches the console as one
   * string. Give it for terminals and system logs. Leave it out for a browser,
   * where the console keeps objects expandable.
   */
  inspect?: (value: object) => string;
}

export interface ChildLogger {
  debug(...values: unknown[]): void;
  info(...values: unknown[]): void;
  warn(...values: unknown[]): void;
  error(...values: unknown[]): void;
  /**
   * A logger whose lines start with `[prefix]`, for telling parts of an app
   * apart. It has no level of its own: it follows the main logger's.
   */
  extend(prefix: string, color: ColorName): ChildLogger;
}

export interface Logger extends ChildLogger {
  /**
   * The least severe level that is logged, by this logger and every logger
   * extended from it. Can be changed at any time.
   */
  level: LogLevel;
}

interface Prefix {
  text: string;
  color: ColorName;
}

type Method = Exclude<LogLevel, 'silent'>;
type Write = (
  method: Method,
  prefixes: Prefix[],
  values: unknown[],
  context: Record<string, unknown>,
) => void;

const LEVEL_COLOR = { debug: gray, info: blue, warn: yellow, error: red } as const;

/** Cloud Logging's names for our levels. */
const SEVERITY = { debug: 'DEBUG', info: 'INFO', warn: 'WARNING', error: 'ERROR' } as const;

export function createLogger({ level, format, colors, context, inspect }: LoggerOptions): Logger {
  const write = format === 'json' ? writeJson : createPrettyWriter(colors, inspect);

  const log =
    (method: Method, prefixes: Prefix[]) =>
    (...values: unknown[]) => {
      if (LEVELS.indexOf(method) > LEVELS.indexOf(logger.level)) return;
      try {
        write(method, prefixes, values, sanitize(context?.() ?? {}) as Record<string, unknown>);
      } catch (error) {
        // Logging must never break the code that logs.
        console.error('Could not write a log line:', safeString(error));
      }
    };

  const withPrefixes = (prefixes: Prefix[]): ChildLogger => ({
    debug: log('debug', prefixes),
    info: log('info', prefixes),
    warn: log('warn', prefixes),
    error: log('error', prefixes),
    extend: (text, color) => withPrefixes([...prefixes, { text, color }]),
  });

  const logger: Logger = { level, ...withPrefixes([]) };
  return logger;
}

/** One line of JSON for Cloud Logging. */
const writeJson: Write = (method, prefixes, values, context) => {
  const errors: LoggedError[] = [];
  const message = values
    .map((value) => {
      const safe = sanitize(value);
      if (value instanceof Error && isLoggedError(safe)) {
        errors.push(safe);
        return safe.message;
      }
      return typeof safe === 'object' && safe !== null ? JSON.stringify(safe) : String(safe);
    })
    .join(' ');
  const [error, ...otherErrors] = errors;

  console.log(
    JSON.stringify({
      severity: SEVERITY[method],
      message,
      time: new Date().toISOString(),
      ...context,
      ...(prefixes.length > 0 && { scope: prefixes.map(({ text }) => text).join(':') }),
      ...(error && { error }),
      ...(otherErrors.length > 0 && { errors: otherErrors }),
    }),
  );
};

/** A readable line for terminals, system logs and browser consoles. */
function createPrettyWriter(colors: boolean, inspect?: (value: object) => string): Write {
  const render = (value: unknown): string | object => {
    if (value instanceof StyledText) return colors ? value.toAnsi() : value.text;
    const safe = sanitize(value);
    if (value instanceof Error && isLoggedError(safe)) return renderError(safe);
    if (typeof safe !== 'object' || safe === null) return String(safe);
    return inspect ? inspect(safe) : safe;
  };

  return (method, prefixes, values, context) => {
    const details = Object.entries(context).map(([key, value]) => `${key}=${safeString(value)}`);
    const suffix = details.length > 0 ? [gray(details.join(' '))] : [];
    // The colour of the time shows the level. Without colours, name it.
    const time = LEVEL_COLOR[method](new Date().toTimeString().slice(0, 8));
    const level = colors ? [] : [method.toUpperCase()];
    const tags = prefixes.map(({ text, color }) => colorsByName[color](`[${text}]`));
    const parts = [time, ...level, ...tags, ...values, ...suffix];
    console[method](...toConsoleArguments(parts.map(render)));
  };
}

/**
 * One string, which every console prints as it is. With objects, a format
 * string that marks their places: browsers read colour codes only in there.
 */
function toConsoleArguments(parts: (string | object)[]): unknown[] {
  const objects = parts.filter((part) => typeof part === 'object');
  if (objects.length === 0) return [parts.join(' ')];
  const format = parts.map((part) =>
    typeof part === 'string' ? part.replaceAll('%', '%%') : '%o',
  );
  return [format.join(' '), ...objects];
}

const isLoggedError = (value: unknown): value is LoggedError =>
  typeof value === 'object' && value !== null && 'message' in value && 'name' in value;

/** The stack, then any other chosen fields, then the errors behind it. */
function renderError({ name, message, stack, cause, errors, ...rest }: LoggedError): string {
  // Safari and Hermes leave the message out of the stack.
  const title = `${name}: ${message}`;
  const lines = stack?.includes(message) ? [stack] : [title, ...(stack ? [stack] : [])];
  if (Object.keys(rest).length > 0) lines.push(JSON.stringify(rest));

  const nested = (label: string, value: unknown) =>
    lines.push(`${label}: ${isLoggedError(value) ? renderError(value) : JSON.stringify(value)}`);
  if (cause !== undefined) nested('Caused by', cause);
  errors?.forEach((error) => nested('Contains', error));
  return lines.join('\n');
}
