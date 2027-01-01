import {
  addClientMethod,
  addExport,
  addMock,
  addToRouteList,
  clientMethods,
  routeEndpoints,
  routeNames,
} from './edits.ts';

/** Compare code, not layout: Prettier runs on the result. */
const code = (text: string | null) => text?.replace(/\s+/g, ' ').replace(/,? ([\])}])/g, ' $1');

const signup = { list: 'privateRoutes', name: 'signup', module: './auth/signup.js' };

describe('addToRouteList', () => {
  const file = (list: string) =>
    `import { login } from './auth/login.js';\n\nexport const privateRoutes = ${list};\nexport const userRoutes = [login] as const;\n`;

  test.each([
    ['an empty list', '[] as const', '[signup] as const'],
    ['a list with an entry', '[one] as const', '[one, signup] as const'],
    ['a trailing comma', '[one,] as const', '[one, signup] as const'],
    ['a multi-line list', '[\n  one,\n  two,\n] as const', '[ one, two, signup ] as const'],
    ['a list without as const', '[one]', '[one, signup]'],
  ])('adds to the end of %s', (_, before, after) => {
    const result = addToRouteList(file(before), signup)!;
    const list = /privateRoutes = ([^;]*);/.exec(result)![1]!;
    const bare = (text: string) => text.replace(/\s/g, '').replace(',]', ']');
    expect(bare(list)).toBe(bare(after));
    expect(result).toContain("import { signup } from './auth/signup.js';");
    expect(result).toContain('userRoutes = [login] as const');
  });

  test('keeps a comment on the last entry, and the new entry out of it', () => {
    const result = addToRouteList(file('[\n  one, // first\n] as const'), signup)!;
    expect(result).toMatch(/one, \/\/ first\n\s*signup/);
  });

  test('changes nothing when the entry is already there', () => {
    const once = addToRouteList(file('[] as const'), signup)!;
    expect(addToRouteList(once, signup)).toBe(once);
  });

  test('adds an import to a file without any', () => {
    const result = addToRouteList(
      '/** Doc. */\nexport const privateRoutes = [] as const;\n',
      signup,
    );
    expect(result).toMatch(/^import \{ signup \} from '\.\/auth\/signup\.js';\n/);
    expect(result).toMatch(/\/\*\* Doc\. \*\/\nexport const privateRoutes = \[signup\]/);
  });

  test.each([
    ['is missing', 'export const other = [] as const;'],
    ['is not an array', 'export const privateRoutes = build();'],
    ['is only mentioned in a comment', '// export const privateRoutes = [] as const;'],
  ])('finds nothing when the list %s', (_, source) => {
    expect(addToRouteList(source, signup)).toBeNull();
  });
});

describe('addExport', () => {
  test('adds after the exports that are there', () => {
    expect(addExport("export * from './login.js';\n", './signup.js')).toBe(
      "export * from './login.js';\nexport * from './signup.js';\n",
    );
  });

  test('starts an empty file', () => {
    expect(addExport('', './signup.js')).toBe("export * from './signup.js';\n");
  });

  test('changes nothing when it is already there', () => {
    const source = 'export * from "./signup.js";\n';
    expect(addExport(source, './signup.js')).toBe(source);
  });
});

const CLIENT = `import { hc } from 'hono/client';
import {
  HealthResponseSchema,
  type HealthResponse,
} from '@bandwich/api-schemas';

export interface ApiClient {
  health(): Promise<HealthResponse>;
}

export function createApiClient(): ApiClient {
  const client = hc('');
  const nested = () => {
    return { decoy: 1 };
  };
  return {
    health: () => parse(client.health.$get(), HealthResponseSchema),
  };
}
`;

const method = {
  name: 'signup',
  schemas: ['SignupResponseSchema'],
  types: ['SignupRequest', 'SignupResponse'],
  signature: 'signup(body: SignupRequest): Promise<SignupResponse>;',
  implementation: 'signup: (body) => call(body)',
};

describe('addClientMethod', () => {
  test('adds the imports, the interface method and the implementation', () => {
    expect(code(addClientMethod(CLIENT, method))).toBe(
      code(`import { hc } from 'hono/client';
import {
  HealthResponseSchema, SignupResponseSchema,
  type HealthResponse,
  type SignupRequest,
  type SignupResponse,
} from '@bandwich/api-schemas';

export interface ApiClient {
  health(): Promise<HealthResponse>;
  signup(body: SignupRequest): Promise<SignupResponse>;
}

export function createApiClient(): ApiClient {
  const client = hc('');
  const nested = () => {
    return { decoy: 1 };
  };
  return {
    health: () => parse(client.health.$get(), HealthResponseSchema),
    signup: (body) => call(body),
  };
}
`),
    );
  });

  test('changes nothing when the method is already there', () => {
    const once = addClientMethod(CLIENT, method)!;
    expect(addClientMethod(once, method)).toBe(once);
  });

  test('adds a comma after a last property that has none', () => {
    const source = CLIENT.replace('HealthResponseSchema),\n', 'HealthResponseSchema)\n');
    expect(addClientMethod(source, method)).toMatch(
      /HealthResponseSchema\),\s*signup: \(body\) => call\(body\)/,
    );
  });

  test.each([
    ['interface', 'interface ApiClient', 'interface Renamed'],
    ['function', 'function createApiClient', 'function renamed'],
    ['returned object', 'return {\n    health', 'const x = {\n    health'],
  ])('finds nothing when the %s is gone', (_, from, to) => {
    expect(addClientMethod(CLIENT.replace(from, to), method)).toBeNull();
  });
});

describe('addMock', () => {
  const MOCKS = `import { LoginResponseSchema } from '@bandwich/api-schemas';
import { loginResponseFactory } from '../api/index.js';
import { mockRoute } from './mock-route.js';

export const mockApi = {
  login: mockRoute({ schema: LoginResponseSchema, factory: loginResponseFactory }),
};
`;
  const mock = {
    name: 'signup',
    schema: 'SignupResponseSchema',
    factory: 'signupResponseFactory',
    entry: 'signup: mockRoute({ status: 201 })',
  };

  test('adds the imports and the entry', () => {
    expect(code(addMock(MOCKS, mock))).toBe(
      code(`import { LoginResponseSchema, SignupResponseSchema } from '@bandwich/api-schemas';
import { loginResponseFactory, signupResponseFactory } from '../api/index.js';
import { mockRoute } from './mock-route.js';

export const mockApi = {
  login: mockRoute({ schema: LoginResponseSchema, factory: loginResponseFactory }),
  signup: mockRoute({ status: 201 }),
};
`),
    );
  });

  test('changes nothing when the entry is already there', () => {
    const once = addMock(MOCKS, mock)!;
    expect(addMock(once, mock)).toBe(once);
  });

  test('finds nothing when mockApi is gone', () => {
    expect(addMock(MOCKS.replace('mockApi', 'renamed'), mock)).toBeNull();
  });
});

test('clientMethods lists the methods of the client', () => {
  expect(clientMethods(addClientMethod(CLIENT, method)!)).toEqual(['health', 'signup']);
});

test('routeNames lists the routes in both lists', () => {
  expect(
    routeNames('export const privateRoutes = [a] as const;\nexport const userRoutes = [b, c];'),
  ).toEqual(['a', 'b', 'c']);
});

describe('routeEndpoints', () => {
  test('reads the method and path of a route, declared apart or inline', () => {
    const source = `
      const route = createRoute({ method: 'post', path: '/auth/login', tags: ['Auth'] });
      export const a = defineUserRoute({ route: createRoute({ path: "/bands", method: "get" }) });`;
    expect(routeEndpoints(source)).toEqual([
      { method: 'post', path: '/auth/login' },
      { method: 'get', path: '/bands' },
    ]);
  });

  test('ignores comments, other calls and values it cannot read', () => {
    const source = `
      // createRoute({ method: 'post', path: '/comment' });
      other({ method: 'post', path: '/other' });
      createRoute({ method, path: '/variable' });`;
    expect(routeEndpoints(source)).toEqual([]);
  });
});
