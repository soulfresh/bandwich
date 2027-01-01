/** A mistake in what was asked for, as opposed to a bug: shown without a stack trace. */
export class RouteError extends Error {}

export const METHODS = ['post', 'get', 'put', 'patch', 'delete'] as const;
export type Method = (typeof METHODS)[number];

export type Access = 'private' | 'user';
export type Status = 200 | 201;

export interface Segment {
  kind: 'fixed' | 'param';
  /** Without the braces of a parameter. */
  text: string;
}

export interface Answers {
  version: string;
  isNewVersion: boolean;
  segments: Segment[];
  method: Method;
  access: Access;
  name: string;
  status: Status;
  summary: string;
  description: string;
}

/** The answers, and everything that follows from them. */
export interface Route extends Answers {
  /** As OpenAPI writes it, without the version: `/bands/{bandId}`. */
  path: string;
  params: string[];
  /** Folders under the version, in both the API and the schemas package. */
  folders: string[];
  /** Without an extension. */
  fileName: string;
  tag: string;
  /** What the names of the schemas and types start with. */
  typeName: string;
  hasBody: boolean;
}

/** A route that is already there. */
export interface Endpoint {
  version: string;
  method: string;
  /** Without the version: `/bands/{bandId}`. */
  path: string;
  file: string;
}

const VERSION = /^v\d+$/;
const FIXED_SEGMENT = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;

/** Not usable as `export const <name>`. */
const RESERVED_WORDS = new Set(
  `arguments await break case catch class const continue debugger default delete do else enum eval
  export extends false finally for function if implements import in instanceof interface let new null
  package private protected public return static super switch this throw true try typeof undefined
  var void while with yield`.split(/\s+/),
);

/** Already mean something in the files a route's name is written to. */
const NAMES_IN_FILES = new Set([
  'route',
  'createRoute',
  'definePrivateRoute',
  'defineUserRoute',
  'privateRoutes',
  'userRoutes',
  // The file would be the schema folder's own index.ts.
  'index',
]);

const PUBLIC_NOT_SUPPORTED = `Public routes are not supported yet.

We have not decided where they go. Everything under /v1 runs the auth
middleware, so a public route needs a place outside it. Decide that first
(apps/api/src/app.ts mounts the routes), then add support to this generator.`;

const versionNumber = (version: string) => Number(version.slice(1));
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const camelCase = (kebab: string) =>
  kebab.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
const kebabCase = (camel: string) =>
  camel
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();

/** The versions a route can go in: the existing ones, newest first, or the next one. */
export function versionChoices(versions: string[]): { existing: string[]; next: string } {
  const existing = versions.toSorted((a, b) => versionNumber(b) - versionNumber(a));
  return { existing, next: `v${existing[0] ? versionNumber(existing[0]) + 1 : 1}` };
}

export function parseVersion(text: string, versions: string[]): string {
  const { existing, next } = versionChoices(versions);
  if (text !== next && !existing.includes(text)) {
    throw new RouteError(
      `There is no version "${text}". Choose ${[...existing, `${next} (new)`].join(', ')}.`,
    );
  }
  return text;
}

/**
 * Read a path, which may start with a version. `flagVersion` is a version given
 * separately; the two may not disagree.
 */
export function parsePath(
  text: string,
  versions: string[],
  flagVersion?: string,
): { version: string | undefined; segments: Segment[] } {
  const parts = text
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .split('/');

  let version = flagVersion;
  if (VERSION.test(parts[0]!)) {
    const inPath = parts.shift()!;
    if (flagVersion !== undefined && flagVersion !== inPath) {
      throw new RouteError(`The path says ${inPath} but --api-version says ${flagVersion}.`);
    }
    version = inPath;
  }
  if (version !== undefined) parseVersion(version, versions);

  const segments = parts.filter((part, _, all) => part || all.length > 1).map(parseSegment);
  if (!segments.some((segment) => segment.kind === 'fixed')) {
    throw new RouteError('The path needs at least one fixed segment, such as auth/signup.');
  }
  const params = segments.filter((s) => s.kind === 'param').map((s) => s.text);
  const repeated = params.find((param, i) => params.indexOf(param) !== i);
  if (repeated) throw new RouteError(`The path has the parameter {${repeated}} twice.`);
  return { version, segments };
}

function parseSegment(part: string): Segment {
  const param = /^\{(.*)\}$/.exec(part)?.[1];
  if (param !== undefined) {
    if (!CAMEL_CASE.test(param)) {
      throw new RouteError(`The parameter "${part}" must be camelCase, such as {bandId}.`);
    }
    return { kind: 'param', text: param };
  }
  if (!FIXED_SEGMENT.test(part)) {
    throw new RouteError(
      `The path segment "${part}" must be kebab-case, such as sign-up, or a parameter, such as {bandId}.`,
    );
  }
  return { kind: 'fixed', text: part };
}

export function parseMethod(text: string): Method {
  const method = METHODS.find((m) => m === text.toLowerCase());
  if (!method) {
    const choices = METHODS.map((m) => m.toUpperCase()).join(', ');
    throw new RouteError(`The method "${text}" must be one of ${choices}.`);
  }
  return method;
}

export function parseAccess(text: string): Access {
  if (text === 'public') throw new RouteError(PUBLIC_NOT_SUPPORTED);
  if (text !== 'private' && text !== 'user') {
    throw new RouteError(`Who may call the route must be private or user, not "${text}".`);
  }
  return text;
}

export function parseStatus(text: string, method: Method): Status {
  if (text === '200') return 200;
  if (text === '201' && method === 'post') return 201;
  throw new RouteError(`The success status "${text}" must be 200, or 201 for POST.`);
}

export function parseText(text: string, label: string): string {
  const trimmed = text.trim();
  if (!trimmed) throw new RouteError(`${label} is required.`);
  return trimmed;
}

const pathOf = (segments: Segment[]) =>
  segments.map((s) => (s.kind === 'param' ? `/{${s.text}}` : `/${s.text}`)).join('');

/**
 * Refuse a second route for a method and URL, because only one of them would
 * ever run. Parameters match whatever they are called.
 */
export function checkEndpoint(
  endpoints: Endpoint[],
  { version, method, segments }: Pick<Answers, 'version' | 'method' | 'segments'>,
): void {
  const shape = (path: string) => path.replace(/\{[^}]*\}/g, '{}');
  const taken = endpoints.find(
    (endpoint) =>
      endpoint.version === version &&
      endpoint.method.toLowerCase() === method &&
      shape(endpoint.path) === shape(pathOf(segments)),
  );
  if (taken) {
    throw new RouteError(
      `There is already a route for ${method.toUpperCase()} /${version}${taken.path}, in ${taken.file}.`,
    );
  }
}

/** `taken` is every route and client method there is, in any version. */
export function parseName(name: string, taken: string[], version: string): string {
  if (!CAMEL_CASE.test(name)) {
    throw new RouteError(`The name "${name}" must be camelCase, such as createBand.`);
  }
  if (RESERVED_WORDS.has(name) || NAMES_IN_FILES.has(name)) {
    throw new RouteError(`The name "${name}" cannot be used, because it already means something.`);
  }
  if (taken.includes(name)) {
    const suggestion =
      versionNumber(version) > 1 ? `, such as ${name}${version.toUpperCase()}` : '';
    throw new RouteError(
      `There is already a route or client method named "${name}". Choose another name${suggestion}.`,
    );
  }
  return name;
}

/**
 * A default name, when the path says enough for one. `bands` alone does not say
 * whether the route lists or creates.
 */
export function suggestName(segments: Segment[]): string | undefined {
  const last = segments.at(-1);
  const fixed = segments.filter((segment) => segment.kind === 'fixed');
  return last?.kind === 'fixed' && fixed.length >= 2 ? camelCase(last.text) : undefined;
}

export function deriveRoute(answers: Answers): Route {
  const { segments, name, method } = answers;
  const fixed = segments.filter((s) => s.kind === 'fixed').map((s) => s.text);
  const fileName = kebabCase(name);
  return {
    ...answers,
    path: pathOf(segments),
    params: segments.filter((s) => s.kind === 'param').map((s) => s.text),
    folders: fixed.at(-1) === fileName ? fixed.slice(0, -1) : fixed,
    fileName,
    tag: capitalise(fixed[0]!),
    typeName: capitalise(name),
    hasBody: method === 'post' || method === 'put' || method === 'patch',
  };
}
