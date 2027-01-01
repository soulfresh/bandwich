import { deriveRoute, parsePath, type Answers } from './answers.ts';
import {
  clientMethod,
  factoryFile,
  handlerFile,
  mockEntry,
  schemaFile,
  testFile,
} from './templates.ts';

function route(over: Partial<Answers> & { path?: string } = {}) {
  const { path = 'auth/signup', ...rest } = over;
  return deriveRoute({
    version: 'v1',
    isNewVersion: false,
    segments: parsePath(path, ['v1']).segments,
    method: 'post',
    access: 'private',
    name: 'signup',
    status: 200,
    summary: 'Sign up.',
    description: 'Create an account.',
    ...rest,
  });
}

const getBand = { path: 'bands/{bandId}', method: 'get', name: 'getBand' } as const;
const updateBand = { path: 'bands/{bandId}', method: 'patch', name: 'updateBand' } as const;

/** The statuses a handler documents, in order. */
const statuses = (text: string) =>
  [...text.matchAll(/^ {4}(\d{3}): \{/gm)].map((m) => Number(m[1]));

describe('schemaFile', () => {
  const exported = (text: string) =>
    [...text.matchAll(/export (?:const|type) (\w+)/g)].map((m) => m[1]);

  test('has a request and a response for a method with a body', () => {
    expect(exported(schemaFile(route()))).toEqual([
      'SignupRequestSchema',
      'SignupRequest',
      'SignupResponseSchema',
      'SignupResponse',
    ]);
  });

  test('has parameters, and no request, for a GET with parameters', () => {
    const text = schemaFile(route(getBand));
    expect(exported(text)).toEqual([
      'GetBandParamsSchema',
      'GetBandParams',
      'GetBandResponseSchema',
      'GetBandResponse',
    ]);
    expect(text).toContain('bandId: z.string()');
  });
});

describe('handlerFile', () => {
  test.each([
    ['a private route with a body', {}, [200, 400, 401, 500, 503]],
    ['a 201', { status: 201 }, [201, 400, 401, 500, 503]],
    ['a user route', { access: 'user' }, [200, 400, 401, 403, 500, 503]],
    ['parameters', getBand, [200, 400, 401, 500, 503]],
    [
      'neither a body nor parameters',
      { path: 'bands', method: 'get', name: 'listBands' },
      [200, 401, 500, 503],
    ],
  ] as const)('documents the statuses of %s', (_, over, expected) => {
    expect(statuses(handlerFile(route(over)))).toEqual(expected);
  });

  test.each([
    ['private', 'definePrivateRoute'],
    ['user', 'defineUserRoute'],
  ] as const)('defines a %s route with %s', (access, define) => {
    const text = handlerFile(route({ access }));
    expect(text).toContain(`export const signup = ${define}({`);
    expect(text).toContain(`import { ${define} } from '../../../define-route.js'`);
  });

  test('answers 501 not_implemented', () => {
    expect(handlerFile(route())).toMatch(/throw new ApiHttpError\(501, 'not_implemented'/);
  });

  test('sends parameters and a body to the right schemas', () => {
    const text = handlerFile(route(updateBand));
    expect(text).toContain('params: UpdateBandParamsSchema');
    expect(text).toContain("{ 'application/json': { schema: UpdateBandRequestSchema } }");
  });

  test('has no request for a route that takes nothing', () => {
    const text = handlerFile(route({ path: 'bands', method: 'get', name: 'listBands' }));
    expect(text).not.toContain('request:');
  });

  test('escapes quotes, backslashes and newlines in the text it is given', () => {
    const summary = `It's a "band" \\ \n\${x}`;
    const literal = /summary: (.*),\n/.exec(handlerFile(route({ summary })))![1]!;
    expect(JSON.parse(literal)).toBe(summary);
  });

  test('imports from the right depth', () => {
    const text = handlerFile(route({ path: 'signup' }));
    expect(text).toContain("from '../../define-route.js'");
  });
});

describe('testFile', () => {
  test('types the body so that a new required field shows up in typecheck', () => {
    expect(testFile(route())).toContain('const body: SignupRequest = {};');
  });

  test('sends no body for a GET', () => {
    expect(testFile(route(getBand))).not.toContain('body');
  });

  test('gives a user route a caller who exists', () => {
    expect(testFile(route({ access: 'user' }))).toContain('fakePoolWithUser()');
    expect(testFile(route())).not.toContain('fakePoolWithUser');
  });

  test('fills in parameters in the URL it calls', () => {
    const text = testFile(route(getBand));
    expect(text).toMatch(/request\(\s*'\/v1\/bands\/[^{}']+'/);
  });

  test('expects the chosen status in the failing case', () => {
    expect(testFile(route({ status: 201 }))).toMatch(/test\.failing\([\s\S]*toBe\(201\)/);
  });
});

describe('clientMethod', () => {
  test('passes a body', () => {
    expect(clientMethod(route())).toEqual({
      name: 'signup',
      schemas: ['SignupResponseSchema'],
      types: ['SignupRequest', 'SignupResponse'],
      signature: 'signup(body: SignupRequest): Promise<SignupResponse>;',
      implementation:
        'signup: (body) => parse(client.v1.auth.signup.$post({ json: body }), SignupResponseSchema)',
    });
  });

  test('puts parameters before the body, and in brackets', () => {
    expect(clientMethod(route(updateBand))).toMatchObject({
      signature:
        'updateBand(params: UpdateBandParams, body: UpdateBandRequest): Promise<UpdateBandResponse>;',
      implementation:
        "updateBand: (params, body) => parse(client.v1.bands[':bandId'].$patch({ param: params, json: body }), UpdateBandResponseSchema)",
    });
  });

  test('takes no arguments when the route takes nothing', () => {
    expect(
      clientMethod(route({ path: 'band-members', method: 'get', name: 'listMembers' })),
    ).toMatchObject({
      signature: 'listMembers(): Promise<ListMembersResponse>;',
      implementation:
        "listMembers: () => parse(client.v1['band-members'].$get(), ListMembersResponseSchema)",
    });
  });
});

test('factoryFile types the factory by what the response schema accepts', () => {
  const text = factoryFile(route(getBand));
  expect(text).toContain("import type { GetBandResponseSchema } from '@bandwich/api-schemas';");
  expect(text).toContain(
    'export const getBandResponseFactory = Factory.define<z.input<typeof GetBandResponseSchema>>',
  );
});

describe('mockEntry', () => {
  test('has the method, URL and success status of the route', () => {
    const mock = mockEntry(route({ status: 201 }));
    expect(mock).toMatchObject({
      name: 'signup',
      schema: 'SignupResponseSchema',
      factory: 'signupResponseFactory',
    });
    expect(mock.entry).toMatch(/^signup: mockRoute\(\{/);
    expect(mock.entry).toContain("method: 'post'");
    expect(mock.entry).toContain("path: '/v1/auth/signup'");
    expect(mock.entry).toContain('status: 201');
  });

  test('writes parameters as MSW does', () => {
    expect(mockEntry(route(getBand)).entry).toContain("path: '/v1/bands/:bandId'");
  });
});
