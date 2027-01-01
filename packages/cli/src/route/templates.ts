import type { Route } from './answers.ts';
import type { ClientMethod, Mock } from './edits.ts';

/**
 * The contents of the files a new route needs. ESLint and Prettier run on the
 * results, so only the code has to be right here, not its layout.
 */

const VALID_IDENTIFIER = /^[a-zA-Z_$][\w$]*$/;

/** What a parameter is replaced with in the generated test: an ID like ours. */
const EXAMPLE_ID = '0199d1f2-7c3a-7b1e-8f00-1234567890ab';

/** JSON escapes everything that a JavaScript string must. */
const literal = (text: string) => JSON.stringify(text);

const names = ({ typeName }: Route) => ({
  request: `${typeName}Request`,
  params: `${typeName}Params`,
  response: `${typeName}Response`,
});

const factoryName = (route: Route) => `${route.name}ResponseFactory`;

export function schemaFile(route: Route): string {
  const { request, params, response } = names(route);
  const schema = (name: string, fields = '') =>
    `export const ${name}Schema = z.object({${fields}});
export type ${name} = z.infer<typeof ${name}Schema>;
`;
  return [
    `import { z } from 'zod';\n`,
    route.params.length > 0 &&
      schema(params, ` ${route.params.map((param) => `${param}: z.string()`).join(', ')} `),
    route.hasBody && schema(request),
    schema(response),
  ]
    .filter(Boolean)
    .join('\n');
}

export function handlerFile(route: Route): string {
  const { request, params, response } = names(route);
  const define = route.access === 'user' ? 'defineUserRoute' : 'definePrivateRoute';
  const root = '../'.repeat(route.folders.length + 2);
  const hasParams = route.params.length > 0;

  const schemas = [
    'ErrorEnvelopeSchema',
    hasParams && `${params}Schema`,
    route.hasBody && `${request}Schema`,
    `${response}Schema`,
  ].filter(Boolean);

  const json = (schema: string) => `{ 'application/json': { schema: ${schema} } }`;
  const inputs = [
    hasParams && `    params: ${params}Schema,\n`,
    route.hasBody && `    body: { content: ${json(`${request}Schema`)}, required: true },\n`,
  ]
    .filter(Boolean)
    .join('');

  const answer = (status: number, description: string, schema = 'ErrorEnvelopeSchema') =>
    `    ${status}: {
      description: ${literal(description)},
      content: ${json(schema)},
    },
`;
  const responses = [
    answer(route.status, route.status === 201 ? 'Created' : 'Success', `${response}Schema`),
    inputs && answer(400, 'Invalid request'),
    answer(401, 'Invalid token'),
    route.access === 'user' && answer(403, 'User not found'),
    answer(500, 'Internal server error'),
    answer(503, 'The token could not be checked; try again later'),
  ]
    .filter(Boolean)
    .join('');

  return `import { createRoute } from '@hono/zod-openapi';
import { ${schemas.join(', ')} } from '@bandwich/api-schemas';
import { ${define} } from '${root}define-route.js';
import { ApiHttpError } from '${root}errors.js';

const route = createRoute({
  method: '${route.method}',
  path: '${route.path}',
  tags: [${literal(route.tag)}],
  summary: ${literal(route.summary)},
  description: ${literal(route.description)},
${inputs && `  request: {\n${inputs}  },\n`}  responses: {
${responses}  },
});

export const ${route.name} = ${define}({
  route,
  handler: () => {
    throw new ApiHttpError(501, 'not_implemented', 'Not implemented');
  },
});
`;
}

export function testFile(route: Route): string {
  const { request } = names(route);
  const root = '../'.repeat(route.folders.length + 2);
  const method = route.method.toUpperCase();
  const pool = route.access === 'user' ? 'fakePoolWithUser' : 'fakePool';
  const documented = `/${route.version}${route.path}`;
  const url = documented.replace(/\{\w+\}/g, EXAMPLE_ID);

  const init = route.hasBody
    ? `const body: ${request} = {};
  return {
    method: '${method}',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };`
    : `return { method: '${method}', headers };`;

  return `${route.hasBody ? `import type { ${request} } from '@bandwich/api-schemas';\n` : ''}import { createApp } from '${root}app.js';
import { authHeaders } from '${root}testing/auth.js';
import { ${pool} } from '${root}testing/fake-pool.js';

jest.mock('${root}firebase.js');

function ${route.name}Request(headers: Record<string, string> = {}) {
  ${init}
}

/** The real app, so these also cover how the route is listed and mounted. */
const buildApp = () => createApp(${pool}().pool);

describe('${method} ${documented}', () => {
  test('is served by the API', async () => {
    // Every path under a version answers 401 without a token, listed or not.
    const res = await buildApp().request('/openapi.json');
    const { paths } = (await res.json()) as { paths: Record<string, object> };
    expect(paths['${documented}']).toHaveProperty('${route.method}');
  });

  test('returns 401 without a token', async () => {
    const res = await buildApp().request('${url}', ${route.name}Request());
    expect(res.status).toBe(401);
  });

  // Not implemented yet. This turns red once it is: then remove \`.failing\`.
  test.failing('returns ${route.status} with a valid token', async () => {
    const res = await buildApp().request('${url}', ${route.name}Request(authHeaders()));
    expect(res.status).toBe(${route.status});
  });
});
`;
}

/** An `index.ts` for a new version, to which its first route is then added. */
export const routeListsFile = () => `/** Need a valid token. */
export const privateRoutes = [] as const;

/** Need a valid token and a user in our database. */
export const userRoutes = [] as const;
`;

/** Empty, like the new schema: adding a required field there fails to compile here. */
export function factoryFile(route: Route): string {
  const { response } = names(route);
  return `import type { ${response}Schema } from '@bandwich/api-schemas';
import { Factory } from 'fishery';
import type { z } from 'zod';

export const ${factoryName(route)} = Factory.define<z.input<typeof ${response}Schema>>(() => ({}));
`;
}

export function mockEntry(route: Route): Mock {
  const schema = `${names(route).response}Schema`;
  const factory = factoryName(route);
  const path = `/${route.version}${route.path}`.replace(/\{(\w+)\}/g, ':$1');
  return {
    name: route.name,
    schema,
    factory,
    entry: `${route.name}: mockRoute({
  method: '${route.method}',
  path: '${path}',
  status: ${route.status},
  schema: ${schema},
  factory: ${factory},
})`,
  };
}

export function clientMethod(route: Route): ClientMethod {
  const { request, params, response } = names(route);
  const hasParams = route.params.length > 0;

  const typed = [hasParams && `params: ${params}`, route.hasBody && `body: ${request}`];
  const args = [hasParams && 'params', route.hasBody && 'body'];
  const sent = [hasParams && 'param: params', route.hasBody && 'json: body'].filter(Boolean);

  const segments = route.segments.map(({ kind, text }) => (kind === 'param' ? `:${text}` : text));
  const access = segments.map((s) => (VALID_IDENTIFIER.test(s) ? `.${s}` : `['${s}']`)).join('');
  const input = sent.length ? `{ ${sent.join(', ')} }` : '';
  const call = `client.${route.version}${access}.$${route.method}(${input})`;

  return {
    name: route.name,
    schemas: [`${response}Schema`],
    types: [hasParams && params, route.hasBody && request, response].filter((t) => t !== false),
    signature: `${route.name}(${typed.filter(Boolean).join(', ')}): Promise<${response}>;`,
    implementation: `${route.name}: (${args.filter(Boolean).join(', ')}) => parse(${call}, ${response}Schema)`,
  };
}
