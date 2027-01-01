import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Invocation } from '../commands/run.ts';
import { generateRoute, type RouteOptions } from './command.ts';
import type { Prompts } from './prompts.ts';

const LISTS = 'apps/api/src/routes/v1/index.ts';
const CLIENT = 'packages/api-client/src/client.ts';
const SCHEMAS = 'packages/api-schemas/src';
const FACTORIES = 'packages/fixtures/src/api';
const MOCKS = 'packages/fixtures/src/msw/mock-api.ts';

const FILES = {
  'apps/api/src/app.ts': `import { privateRoutes, userRoutes } from './routes/v1/index.js';\n`,
  'apps/api/src/routes/health.ts': '',
  [LISTS]: `import { login } from './auth/login.js';

export const privateRoutes = [] as const;
export const userRoutes = [login] as const;
`,
  [CLIENT]: `import { LoginResponseSchema, type LoginResponse } from '@bandwich/api-schemas';

export interface ApiClient {
  login(): Promise<LoginResponse>;
}

export function createApiClient(): ApiClient {
  return {
    login: () => parse(client.v1.auth.login.$post({ json: {} }), LoginResponseSchema),
  };
}
`,
  [`${SCHEMAS}/index.ts`]: `export * from './v1/index.js';\n`,
  [`${SCHEMAS}/v1/index.ts`]: `export * from './auth/index.js';\n`,
  [`${SCHEMAS}/v1/auth/index.ts`]: `export * from './login.js';\n`,
  [`${FACTORIES}/index.ts`]: `export * from './v1/index.js';\n`,
  [`${FACTORIES}/v1/index.ts`]: `export * from './auth/index.js';\n`,
  [`${FACTORIES}/v1/auth/index.ts`]: `export * from './login.js';\n`,
  [MOCKS]: `import { mockRoute } from './mock-route.js';\n\nexport const mockApi = {};\n`,
};

const SIGNUP: RouteOptions = {
  path: 'auth/signup',
  apiVersion: 'v1',
  method: 'POST',
  access: 'private',
  name: 'signup',
  status: '201',
  summary: 'Sign up.',
  description: 'Create an account.',
};

let root: string;

function write(file: string, text: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}
const read = (file: string) => readFileSync(join(root, file), 'utf8');

/** Every file and its text. */
const contents = () =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path.slice(root.length + 1), readFileSync(path, 'utf8')]),
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'bw-route-'));
  for (const [file, text] of Object.entries(FILES)) write(file, text);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Run the command, recording the steps it runs and what it prints. */
async function run(
  options: RouteOptions,
  { prompts, exitCodes = [] }: { prompts?: Prompts; exitCodes?: number[] } = {},
) {
  const steps: Invocation[] = [];
  let output = '';
  const exitCode = await generateRoute(options, root, {
    loadPrompts: prompts && (async () => prompts),
    run: (step) => {
      steps.push(step);
      return exitCodes[steps.length - 1] ?? 0;
    },
    write: (text) => (output += text),
  });
  return { exitCode, output, steps: steps.map((s) => [s.command, ...s.args].join(' ')) };
}

/** Answers questions in order, checking each answer as the real prompts do. */
function answering(...answers: string[]) {
  const asked: { message: string; default?: string; choices?: string[] }[] = [];
  const next = () => {
    const answer = answers.shift();
    if (answer === undefined) throw new Error(`No answer for: ${asked.at(-1)!.message}`);
    return answer;
  };
  const prompts: Prompts = {
    async input({ message, default: initial, validate }) {
      asked.push({ message, default: initial });
      const answer = next() || (initial ?? '');
      const problem = validate(answer);
      if (problem !== true) throw new Error(`Rejected: ${problem}`);
      return answer;
    },
    async select({ message, choices }) {
      asked.push({ message, choices: choices.map((c) => c.value) });
      return next();
    },
  };
  return { prompts, asked };
}

describe('a route in an existing version', () => {
  test('creates the files and adds to the others', async () => {
    const { exitCode } = await run(SIGNUP);

    expect(exitCode).toBe(0);
    expect(read('apps/api/src/routes/v1/auth/signup.ts')).toContain('definePrivateRoute');
    expect(read('apps/api/src/routes/v1/auth/signup.test.ts')).toContain('test.failing');
    expect(read(`${SCHEMAS}/v1/auth/signup.ts`)).toContain('SignupRequestSchema');
    expect(read(`${SCHEMAS}/v1/auth/index.ts`)).toContain("export * from './signup.js';");
    expect(read(LISTS)).toMatch(/privateRoutes = \[signup\]/);
    expect(read(LISTS)).toContain("from './auth/signup.js'");
    expect(read(CLIENT)).toContain('signup(body: SignupRequest)');
    expect(read(`${FACTORIES}/v1/auth/signup.ts`)).toContain('signupResponseFactory');
    expect(read(`${FACTORIES}/v1/auth/index.ts`)).toContain("export * from './signup.js';");
    expect(read(MOCKS)).toContain('signup: mockRoute(');
    expect(read(MOCKS)).toContain("import { signupResponseFactory } from '../api/index.js';");
  });

  test('puts a user route in the user list', async () => {
    await run({ ...SIGNUP, access: 'user' });
    expect(read(LISTS)).toMatch(/privateRoutes = \[\]/);
    expect(read(LISTS)).toMatch(/userRoutes = \[login,\s*signup\]/);
  });

  test.each([
    ['schema', SCHEMAS],
    ['factory', FACTORIES],
  ])('exports every missing %s folder from the one above', async (_, folder) => {
    await run({ ...SIGNUP, path: 'bands/{bandId}/members', name: 'addMember' });
    expect(read(`${folder}/v1/index.ts`)).toContain("export * from './bands/index.js';");
    expect(read(`${folder}/v1/bands/index.ts`)).toBe("export * from './members/index.js';\n");
    expect(read(`${folder}/v1/bands/members/index.ts`)).toBe("export * from './add-member.js';\n");
  });

  test('fixes only its own files, each from its package, then updates the route types', async () => {
    const { steps } = await run(SIGNUP);
    const [schemas, api, fixtures, client, prettier, routes, ...rest] = steps;
    expect(rest).toEqual([]);
    expect(api).toBe(
      `pnpm -C apps/api exec eslint --fix ${['src/routes/v1/auth/signup.ts', 'src/routes/v1/auth/signup.test.ts', 'src/routes/v1/index.ts'].join(' ')}`,
    );
    expect(client).toBe('pnpm -C packages/api-client exec eslint --fix src/client.ts');
    expect(fixtures).toBe(
      'pnpm -C packages/fixtures exec eslint --fix src/api/v1/auth/signup.ts src/api/v1/auth/index.ts src/msw/mock-api.ts',
    );
    expect(schemas).toBe(
      'pnpm -C packages/api-schemas exec eslint --fix src/v1/auth/signup.ts src/v1/auth/index.ts',
    );
    expect(prettier).toMatch(/^pnpm exec prettier --log-level=warn --write /);
    expect(prettier!.split(' ').slice(5)).toHaveLength(9);
    expect(routes).toMatch(/turbo run build --filter=@bandwich\/api-client/);
  });

  test('lists what it created and changed', async () => {
    const { output } = await run(SIGNUP);
    const [, created, changed] = /Created:\n([\s\S]*)Changed:\n([\s\S]*)Next:/.exec(output)!;
    expect(created!.trim().split(/\s+/)).toEqual([
      `${SCHEMAS}/v1/auth/signup.ts`,
      'apps/api/src/routes/v1/auth/signup.ts',
      'apps/api/src/routes/v1/auth/signup.test.ts',
      `${FACTORIES}/v1/auth/signup.ts`,
    ]);
    expect(changed!.trim().split(/\s+/)).toEqual([
      `${SCHEMAS}/v1/auth/index.ts`,
      `${FACTORIES}/v1/auth/index.ts`,
      LISTS,
      CLIENT,
      MOCKS,
    ]);
  });
});

describe('when nothing may be written', () => {
  const unchanged = async (options: RouteOptions, message: RegExp) => {
    const before = contents();
    const { exitCode, output, steps } = await run(options);
    expect(exitCode).toBe(1);
    expect(output).toMatch(message);
    expect(steps).toEqual([]);
    expect(contents()).toEqual(before);
  };

  test('a file it would create exists', async () => {
    write('apps/api/src/routes/v1/auth/signup.test.ts', '// mine');
    await unchanged(SIGNUP, /routes\/v1\/auth\/signup\.test\.ts/);
  });

  test('its factory exists', async () => {
    write(`${FACTORIES}/v1/auth/signup.ts`, '// mine');
    await unchanged(SIGNUP, /fixtures\/src\/api\/v1\/auth\/signup\.ts/);
  });

  test('the same route is generated again', async () => {
    await run(SIGNUP);
    await unchanged(SIGNUP, /already.*signup/);
  });

  test('the name is taken by a route the client does not have', async () => {
    write('apps/api/src/routes/v2/index.ts', 'export const userRoutes = [signup] as const;');
    await unchanged(SIGNUP, /already.*signup/);
  });

  test('another route has the method and URL, whatever its parameters are called', async () => {
    const path = 'apps/api/src/routes/v1/bands/get-band.ts';
    write(path, "const route = createRoute({ method: 'get', path: '/bands/{id}' });");
    await unchanged(
      { path: 'bands/{bandId}', apiVersion: 'v1', method: 'GET' },
      /GET \/v1\/bands\/\{id\}.*routes\/v1\/bands\/get-band\.ts/,
    );
  });

  test('public is chosen, even if other answers are missing or wrong', async () => {
    await unchanged(
      { access: 'public', path: 'NOT//VALID' },
      /Public routes are not supported yet/,
    );
  });

  test('answers are missing without a terminal', async () => {
    const options = { ...SIGNUP, status: undefined, access: undefined };
    await unchanged(options, /--access.*--status/s);
  });
});

describe('a URL that is only partly taken', () => {
  const taken = (method: string, path: string) =>
    write(
      'apps/api/src/routes/v1/auth/other.ts',
      `const route = createRoute({ method: '${method}', path: '${path}' });`,
    );

  test.each([
    ['another method', 'get', '/auth/signup', {}],
    ['a parameter where this route has a fixed segment', 'post', '/auth/{action}', {}],
    ['another version', 'post', '/auth/signup', { apiVersion: 'v2' }],
  ])('is allowed: %s', async (_, method, path, over) => {
    taken(method, path);
    expect((await run({ ...SIGNUP, ...over })).exitCode).toBe(0);
  });
});

describe('questions', () => {
  test('stops as soon as the method makes the route a duplicate', async () => {
    write(
      'apps/api/src/routes/v1/auth/join.ts',
      "const route = createRoute({ method: 'post', path: '/auth/signup' });",
    );
    const { prompts, asked } = answering('auth/signup', 'v1', 'S', 'D', 'POST');
    const { exitCode, output } = await run({}, { prompts });
    expect(exitCode).toBe(1);
    expect(output).toContain('auth/join.ts');
    expect(asked).toHaveLength(5);
  });

  test('asks for everything that was not given, in order', async () => {
    const { prompts, asked } = answering(
      'auth/signup',
      'v1',
      'Sign up.',
      'Create an account.',
      'POST',
      'user',
      '',
      '201',
    );
    const { exitCode } = await run({}, { prompts });

    expect(exitCode).toBe(0);
    expect(asked.map((q) => q.choices ?? q.default ?? q.message)).toEqual([
      expect.stringContaining('Path'),
      ['v1', 'v2'],
      'Summary',
      'Description',
      ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'],
      ['public', 'private', 'user'],
      'signup',
      ['200', '201'],
    ]);
    expect(read('apps/api/src/routes/v1/auth/signup.ts')).toContain('defineUserRoute');
    expect(read('apps/api/src/routes/v1/auth/signup.ts')).toContain('201:');
  });

  test('does not ask for the version when the path has one, or the status unless it is a POST', async () => {
    const { prompts, asked } = answering('v1/bands', 'S', 'D', 'GET', 'private', 'listBands');
    expect((await run({}, { prompts })).exitCode).toBe(0);
    expect(asked).toHaveLength(6);
  });

  test('asks only for what is missing', async () => {
    const { prompts, asked } = answering('Sign up.');
    expect((await run({ ...SIGNUP, summary: undefined }, { prompts })).exitCode).toBe(0);
    expect(asked).toHaveLength(1);
  });

  test('checks what was given before asking anything', async () => {
    const { prompts, asked } = answering();
    const { exitCode, output } = await run({ name: 'Not-Valid' }, { prompts });
    expect(exitCode).toBe(1);
    expect(output).toContain('Not-Valid');
    expect(asked).toEqual([]);
  });

  test('stops as soon as public is picked', async () => {
    const before = contents();
    const { prompts, asked } = answering('auth/signup', 'v1', 'S', 'D', 'POST', 'public');
    const { exitCode, output } = await run({}, { prompts });
    expect(exitCode).toBe(1);
    expect(output).toMatch(/not supported yet/);
    expect(asked).toHaveLength(6);
    expect(contents()).toEqual(before);
  });

  test('ends quietly on Ctrl-C', async () => {
    const before = contents();
    const cancel = async () => {
      throw Object.assign(new Error('User force closed the prompt'), { name: 'ExitPromptError' });
    };
    const { exitCode, output } = await run({}, { prompts: { input: cancel, select: cancel } });
    expect(exitCode).toBe(130);
    expect(output).not.toContain('force closed');
    expect(contents()).toEqual(before);
  });
});

describe('when part of it fails', () => {
  test('a missing list still creates the files, and prints the lines to add', async () => {
    write(LISTS, 'export const routes = [];\n');
    const { exitCode, output, steps } = await run(SIGNUP);

    expect(exitCode).toBe(1);
    expect(read(LISTS)).toBe('export const routes = [];\n');
    expect(existsSync(join(root, 'apps/api/src/routes/v1/auth/signup.ts'))).toBe(true);
    expect(read(CLIENT)).toContain('signup:');
    expect(steps.length).toBeGreaterThan(0);
    expect(output).toContain(LISTS);
    expect(output).toContain("import { signup } from './auth/signup.js';");
    expect(output).toContain('privateRoutes');
  });

  test('a restructured client is left alone, and its lines are printed', async () => {
    write(CLIENT, 'export {};\n');
    const { exitCode, output } = await run(SIGNUP);
    expect(exitCode).toBe(1);
    expect(read(CLIENT)).toBe('export {};\n');
    expect(output).toContain('signup(body: SignupRequest): Promise<SignupResponse>;');
    expect(output).toContain('client.v1.auth.signup.$post');
  });

  test('restructured mocks are left alone, and their lines are printed', async () => {
    write(MOCKS, 'export {};\n');
    const { exitCode, output } = await run(SIGNUP);
    expect(exitCode).toBe(1);
    expect(read(MOCKS)).toBe('export {};\n');
    expect(read(CLIENT)).toContain('signup:');
    expect(output).toContain(MOCKS);
    expect(output).toContain("import { signupResponseFactory } from '../api/index.js';");
    expect(output).toContain('signup: mockRoute(');
  });

  test("a failing tool stops the steps, keeps the files and gives the tool's exit code", async () => {
    const { exitCode, output, steps } = await run(SIGNUP, { exitCodes: [0, 3] });
    expect(exitCode).toBe(3);
    expect(steps).toHaveLength(2);
    expect(existsSync(join(root, 'apps/api/src/routes/v1/auth/signup.ts'))).toBe(true);
    expect(output).toContain('apps/api/src/routes/v1/auth/signup.ts');
  });
});

describe('a new version', () => {
  const options = { ...SIGNUP, apiVersion: 'v2', access: 'user' };

  test('creates its lists and schema folders', async () => {
    expect((await run(options)).exitCode).toBe(0);
    const lists = read('apps/api/src/routes/v2/index.ts');
    expect(lists).toMatch(/privateRoutes = \[\] as const/);
    expect(lists).toMatch(/userRoutes = \[signup\] as const/);
    expect(read(`${SCHEMAS}/index.ts`)).toContain("export * from './v2/index.js';");
    expect(read(`${SCHEMAS}/v2/index.ts`)).toBe("export * from './auth/index.js';\n");
  });

  test('creates the factory and the mock, which do not need it mounted', async () => {
    await run(options);
    expect(read(`${FACTORIES}/index.ts`)).toContain("export * from './v2/index.js';");
    expect(read(`${FACTORIES}/v2/auth/signup.ts`)).toContain('signupResponseFactory');
    expect(read(MOCKS)).toContain("path: '/v2/auth/signup'");
  });

  test('leaves app.ts and the client alone, and says what to do by hand', async () => {
    const { output, steps } = await run(options);
    expect(read('apps/api/src/app.ts')).toBe(FILES['apps/api/src/app.ts']);
    expect(read(CLIENT)).toBe(FILES[CLIENT]);
    expect(steps.join('\n')).not.toContain('turbo');
    expect(output).toContain('apps/api/src/app.ts');
    expect(output).toContain('client.v2.auth.signup.$post');
  });

  test('refuses a name an earlier version uses, and suggests another', async () => {
    const { exitCode, output } = await run({ ...options, path: 'auth/login', name: 'login' });
    expect(exitCode).toBe(1);
    expect(output).toContain('loginV2');
  });
});
