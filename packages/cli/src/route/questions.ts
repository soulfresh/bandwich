import {
  checkEndpoint,
  METHODS,
  parseAccess,
  parseMethod,
  parseName,
  parsePath,
  parseStatus,
  parseText,
  parseVersion,
  RouteError,
  suggestName,
  versionChoices,
  type Answers,
  type Endpoint,
} from './answers.ts';
import { NAME_HELP, PATH_HELP } from './help.ts';
import type { Prompts } from './prompts.ts';

/** What was given on the command line, unchecked. */
export interface RouteOptions {
  path?: string;
  apiVersion?: string;
  method?: string;
  access?: string;
  name?: string;
  status?: string;
  summary?: string;
  description?: string;
}

/** What the repo already has. */
export interface Existing {
  versions: string[];
  /** Every route and client method, in any version. */
  names: string[];
  endpoints: Endpoint[];
}

/** Turn a parser that throws into the check a prompt runs on each answer. */
const check = (parse: (answer: string) => unknown) => (answer: string) => {
  try {
    parse(answer);
    return true;
  } catch (e) {
    if (e instanceof RouteError) return e.message;
    throw e;
  }
};

const given = <T>(text: string | undefined, parse: (text: string) => T): T | undefined =>
  text === undefined ? undefined : parse(text);

/**
 * Check everything that was given, then ask for the rest. Without `loadPrompts`
 * there is nobody to ask, so a missing answer is an error.
 */
export async function collectAnswers(
  options: RouteOptions,
  { versions, names, endpoints }: Existing,
  loadPrompts: (() => Promise<Prompts>) | undefined,
): Promise<Answers> {
  // First, because `public` stops the command whatever the other answers are.
  let access = given(options.access, parseAccess);
  given(options.apiVersion, (text) => parseVersion(text, versions));
  const readPath = (text: string) => parsePath(text, versions, options.apiVersion);
  let path = given(options.path, readPath);
  let version = path?.version ?? options.apiVersion;
  let method = given(options.method, parseMethod);
  if (path && version && method) {
    checkEndpoint(endpoints, { version, method, segments: path.segments });
  }
  // The version only affects which other name an error suggests.
  const readName = (text: string) => parseName(text, names, version ?? 'v1');
  let name = given(options.name, readName);
  // 200 and 201 are both possible until the method is known.
  let status = given(options.status, (text) => parseStatus(text, method ?? 'post'));
  let summary = given(options.summary, (text) => parseText(text, 'Summary'));
  let description = given(options.description, (text) => parseText(text, 'Description'));

  if (!loadPrompts) {
    const missing = [
      !path && 'the path',
      !version && '--api-version',
      !summary && '--summary',
      !description && '--description',
      !method && '--method',
      !access && '--access',
      !name && '--name',
      !status && (!method || method === 'post') && '--status',
    ].filter(Boolean);
    if (missing.length) {
      throw new RouteError(
        `Without a terminal to ask in, these are required: ${missing.join(', ')}`,
      );
    }
  }

  // Loaded for the first question only, and never when everything was given.
  const input: Prompts['input'] = async (question) => (await loadPrompts!()).input(question);
  const select: Prompts['select'] = async (question) => (await loadPrompts!()).select(question);
  const ask = async <T>(message: string, parse: (answer: string) => T, initial?: string) =>
    parse(await input({ message, default: initial, validate: check(parse) }));

  path ??= await ask(PATH_HELP, readPath);
  version ??= path.version;
  if (!version) {
    const { existing, next } = versionChoices(versions);
    version = await select({
      message: 'Version',
      choices: [
        ...existing.map((value) => ({ value, name: value })),
        { value: next, name: `New version (${next})` },
      ],
    });
  }
  // Before the method and access, because they help to choose both.
  summary ??= await ask('Summary', (text) => parseText(text, 'Summary'));
  description ??= await ask('Description', (text) => parseText(text, 'Description'));
  method ??= parseMethod(
    await select({
      message: 'Method',
      choices: METHODS.map((m) => m.toUpperCase()).map((value) => ({ value, name: value })),
    }),
  );
  checkEndpoint(endpoints, { version, method, segments: path.segments });
  access ??= parseAccess(
    await select({
      message: 'Who may call it',
      choices: [
        { value: 'public', name: 'public: anyone (not supported yet)' },
        { value: 'private', name: 'private: a valid token' },
        { value: 'user', name: 'user: a valid token and a user in our database' },
      ],
    }),
  );
  name ??= await ask(NAME_HELP, readName, suggestName(path.segments));
  if (method !== 'post') {
    status = parseStatus(String(status ?? 200), method);
  } else {
    status ??= parseStatus(
      await select({
        message: 'Success status',
        choices: [
          { value: '200', name: '200 OK' },
          { value: '201', name: '201 Created' },
        ],
      }),
      method,
    );
  }

  return {
    version,
    isNewVersion: !versions.includes(version),
    segments: path.segments,
    method,
    access,
    name,
    status,
    summary,
    description,
  };
}
