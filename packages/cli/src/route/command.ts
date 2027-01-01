import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildRoutesInvocation } from '../commands/generate.ts';
import type { Invocation } from '../commands/run.ts';
import { deriveRoute, RouteError, type Route } from './answers.ts';
import {
  addClientMethod,
  addExport,
  addMock,
  addToRouteList,
  clientMethods,
  routeEndpoints,
  routeNames,
} from './edits.ts';
import type { Prompts } from './prompts.ts';
import { collectAnswers, type Existing, type RouteOptions } from './questions.ts';
import {
  clientMethod,
  factoryFile,
  handlerFile,
  mockEntry,
  routeListsFile,
  schemaFile,
  testFile,
} from './templates.ts';

export type { RouteOptions };

const ROUTES = 'apps/api/src/routes';
const APP = 'apps/api/src/app.ts';
const SCHEMAS = 'packages/api-schemas/src';
const CLIENT = 'packages/api-client/src/client.ts';
const FACTORIES = 'packages/fixtures/src/api';
const MOCKS = 'packages/fixtures/src/msw/mock-api.ts';

export interface RouteDependencies {
  /** Left out when there is no terminal to ask in. */
  loadPrompts?: () => Promise<Prompts>;
  /** Run a step, showing its output, and return its exit code. */
  run: (step: Invocation) => number;
  write: (text: string) => void;
}

/** Lines that someone has to add to a file by hand. */
interface ManualEdit {
  file: string;
  additions: { where: string; lines: string[] }[];
}

interface Plan {
  created: Map<string, string>;
  changed: Map<string, string>;
  notFound: ManualEdit[];
}

/** Create a route and wire it up. Returns the exit code. */
export async function generateRoute(
  options: RouteOptions,
  repoRoot: string,
  { loadPrompts, run, write }: RouteDependencies,
): Promise<number> {
  const read = (file: string) => {
    const path = join(repoRoot, file);
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  };

  let route: Route;
  let plan: Plan;
  try {
    route = deriveRoute(await collectAnswers(options, findExisting(repoRoot, read), loadPrompts));
    plan = planFiles(route, read);
  } catch (e) {
    if (e instanceof RouteError) {
      write(`${e.message}\n`);
      return 1;
    }
    // What the prompts throw on Ctrl-C.
    if (e instanceof Error && e.name === 'ExitPromptError') {
      write('Cancelled. Nothing was written.\n');
      return 130;
    }
    throw e;
  }

  const files = [...plan.created, ...plan.changed];
  for (const [file, text] of files) {
    mkdirSync(dirname(join(repoRoot, file)), { recursive: true });
    writeFileSync(join(repoRoot, file), text);
  }

  let exitCode = 0;
  for (const step of buildSteps(
    files.map(([file]) => file),
    route,
  )) {
    exitCode = run(step);
    if (exitCode !== 0) break;
  }

  write(report(route, plan, exitCode));
  return exitCode || (plan.notFound.length ? 1 : 0);
}

function findExisting(repoRoot: string, read: (file: string) => string | undefined): Existing {
  const versions = readdirSync(join(repoRoot, ROUTES), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^v\d+$/.test(entry.name))
    .map((entry) => entry.name);
  const routes = versions.flatMap((v) => routeNames(read(`${ROUTES}/${v}/index.ts`) ?? ''));
  const endpoints = versions.flatMap((version) =>
    readdirSync(join(repoRoot, ROUTES, version), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file) => `${ROUTES}/${version}/${file}`)
      .flatMap((file) => routeEndpoints(read(file) ?? '').map((e) => ({ ...e, version, file }))),
  );
  return { versions, endpoints, names: [...routes, ...clientMethods(read(CLIENT) ?? '')] };
}

/** Work out every new and changed file, without writing any. */
function planFiles(route: Route, read: (file: string) => string | undefined): Plan {
  const folder = [route.version, ...route.folders].join('/');
  const created = new Map([
    [`${SCHEMAS}/${folder}/${route.fileName}.ts`, schemaFile(route)],
    [`${ROUTES}/${folder}/${route.fileName}.ts`, handlerFile(route)],
    [`${ROUTES}/${folder}/${route.fileName}.test.ts`, testFile(route)],
    [`${FACTORIES}/${folder}/${route.fileName}.ts`, factoryFile(route)],
  ]);
  const inTheWay = [...created.keys()].filter((file) => read(file) !== undefined);
  if (inTheWay.length) {
    throw new RouteError(
      `Nothing was written, because these files already exist:\n${indent(inTheWay)}`,
    );
  }

  const plan: Plan = { created, changed: new Map(), notFound: [] };
  const put = (file: string, before: string | undefined, after: string) => {
    if (before === undefined) created.set(file, after);
    else if (after !== before) plan.changed.set(file, after);
  };

  // Each folder's index exports the next one, down to the new file.
  const path = [route.version, ...route.folders];
  for (const root of [SCHEMAS, FACTORIES]) {
    for (let depth = 0; depth <= path.length; depth++) {
      const file = [root, ...path.slice(0, depth), 'index.ts'].join('/');
      const next = path[depth];
      const before = read(file);
      put(
        file,
        before,
        addExport(before ?? '', next ? `./${next}/index.js` : `./${route.fileName}.js`),
      );
    }
  }

  const lists = `${ROUTES}/${route.version}/index.ts`;
  const entry = {
    list: route.access === 'user' ? 'userRoutes' : 'privateRoutes',
    name: route.name,
    module: `./${[...route.folders, route.fileName].join('/')}.js`,
  };
  const listsBefore = read(lists);
  const listsAfter = addToRouteList(
    listsBefore ?? (route.isNewVersion ? routeListsFile() : ''),
    entry,
  );
  if (listsAfter !== null) {
    put(lists, listsBefore, listsAfter);
  } else {
    plan.notFound.push({
      file: lists,
      additions: [
        { where: 'With the imports', lines: [`import { ${entry.name} } from '${entry.module}';`] },
        { where: `At the end of the ${entry.list} list`, lines: [`${entry.name},`] },
      ],
    });
  }

  // The client cannot call a new version until someone has mounted it.
  if (!route.isNewVersion) {
    const before = read(CLIENT);
    const after = before === undefined ? null : addClientMethod(before, clientMethod(route));
    if (after !== null) put(CLIENT, before, after);
    else plan.notFound.push(clientByHand(route));
  }

  const mocksBefore = read(MOCKS);
  const mocksAfter = mocksBefore === undefined ? null : addMock(mocksBefore, mockEntry(route));
  if (mocksAfter !== null) put(MOCKS, mocksBefore, mocksAfter);
  else plan.notFound.push(mockByHand(route));
  return plan;
}

function clientByHand(route: Route): ManualEdit {
  const { schemas, types, signature, implementation } = clientMethod(route);
  const imported = [...schemas, ...types.map((type) => `type ${type}`)].join(', ');
  return {
    file: CLIENT,
    additions: [
      {
        where: 'With the imports',
        lines: [`import { ${imported} } from '@bandwich/api-schemas';`],
      },
      { where: 'In the ApiClient interface', lines: [signature] },
      { where: 'In the object createApiClient() returns', lines: [`${implementation},`] },
    ],
  };
}

function mockByHand(route: Route): ManualEdit {
  const { schema, factory, entry } = mockEntry(route);
  return {
    file: MOCKS,
    additions: [
      {
        where: 'With the imports',
        lines: [
          `import { ${schema} } from '@bandwich/api-schemas';`,
          `import { ${factory} } from '../api/index.js';`,
        ],
      },
      { where: 'In the mockApi object', lines: `${entry},`.split('\n') },
    ],
  };
}

function buildSteps(files: string[], route: Route): Invocation[] {
  // ESLint reads its config and tsconfig from the package, so run it from there.
  const packages = Map.groupBy(files, (file) => file.split('/').slice(0, 2).join('/'));
  const eslint = [...packages].map(([folder, inPackage]) => ({
    command: 'pnpm',
    args: [
      ...['-C', folder, 'exec', 'eslint', '--fix'],
      ...inPackage.map((file) => file.slice(folder.length + 1)),
    ],
  }));
  const prettier = {
    command: 'pnpm',
    args: ['exec', 'prettier', '--log-level=warn', '--write', ...files],
  };
  return [...eslint, prettier, ...(route.isNewVersion ? [] : [buildRoutesInvocation()])];
}

const indent = (lines: string[], by = 2) =>
  lines.map((line) => `${' '.repeat(by)}${line}`).join('\n');

function byHand({ file, additions }: ManualEdit): string {
  const parts = additions.map(({ where, lines }) => `  ${where}:\n${indent(lines, 4)}`);
  return `${file}\n${parts.join('\n')}`;
}

/** What was done, and what is left to do. */
function report(route: Route, plan: Plan, exitCode: number): string {
  const [schema, handler, test, factory] = plan.created.keys();
  const sections = [`Created:\n${indent([...plan.created.keys()])}`];
  if (plan.changed.size) sections.push(`Changed:\n${indent([...plan.changed.keys()])}`);

  const steps = [
    `Fill in the schemas: ${schema}`,
    `Fill in the mock response to match: ${factory}`,
    `Write the handler: ${handler}`,
    `Remove \`.failing\` once it works: ${test}`,
  ];
  if (route.isNewVersion) {
    steps.unshift(
      `Mount the lists from ${ROUTES}/${route.version}/index.ts in ${APP}. This decides which checks run before the routes, so it is left to you. The new tests fail until it is done.`,
      'Then add the client method below, and run ./bw gen routes',
    );
  }
  sections.push(`Next:\n${steps.map((step, i) => `  ${i + 1}. ${step}`).join('\n')}`);

  if (route.isNewVersion) {
    sections.push(
      `Client method to add once ${route.version} is mounted:\n\n${byHand(clientByHand(route))}`,
    );
  }
  if (plan.notFound.length) {
    sections.push(
      `Could not find where to add these. Add them by hand:\n\n${plan.notFound.map(byHand).join('\n\n')}`,
    );
  }
  if (exitCode !== 0) {
    sections.push(
      'A step failed; its output is above. The files were kept: fix the problem, then run ./bw fix and ./bw gen routes.',
    );
  }
  return `\n${sections.join('\n\n')}\n`;
}
