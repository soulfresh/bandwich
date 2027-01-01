import {
  deriveRoute,
  parseAccess,
  parseMethod,
  parseName,
  parsePath,
  parseStatus,
  parseText,
  parseVersion,
  suggestName,
  versionChoices,
  type Answers,
} from './answers.ts';

const answers = (over: Partial<Answers> & { path?: string } = {}): Answers => {
  const { path = 'auth/signup', ...rest } = over;
  return {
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
  };
};

describe('parsePath', () => {
  test.each(['auth/signup', '/auth/signup', 'auth/signup/', '//auth/signup//'])(
    'ignores leading and trailing slashes: %j',
    (path) => {
      expect(parsePath(path, ['v1'])).toEqual({
        version: undefined,
        segments: [
          { kind: 'fixed', text: 'auth' },
          { kind: 'fixed', text: 'signup' },
        ],
      });
    },
  );

  test('tells parameters from fixed segments', () => {
    expect(parsePath('bands/{bandId}', ['v1']).segments).toEqual([
      { kind: 'fixed', text: 'bands' },
      { kind: 'param', text: 'bandId' },
    ]);
  });

  test.each([
    ['nothing', ''],
    ['only slashes', '/'],
    ['only a version', 'v1'],
    ['an empty segment', 'auth//signup'],
    ['a capital letter', 'Auth/signup'],
    ['snake_case', 'auth/sign_up'],
    ['a trailing hyphen', 'auth/sign-'],
    ['a space', 'auth/sign up'],
    ['a colon parameter', 'bands/:bandId'],
    ['a kebab-case parameter', 'bands/{band-id}'],
    ['a capitalised parameter', 'bands/{BandId}'],
    ['a repeated parameter', 'bands/{id}/members/{id}'],
    ['no fixed segment', '{bandId}'],
  ])('rejects %s', (_, path) => {
    expect(() => parsePath(path, ['v1'])).toThrow();
  });

  test('takes a leading version out of the path', () => {
    expect(parsePath('v1/auth/signup', ['v1'])).toEqual({
      version: 'v1',
      segments: [
        { kind: 'fixed', text: 'auth' },
        { kind: 'fixed', text: 'signup' },
      ],
    });
  });

  test('accepts the next version', () => {
    expect(parsePath('v2/auth/signup', ['v1']).version).toBe('v2');
  });

  test('rejects any other version and lists the choices', () => {
    expect(() => parsePath('v5/auth/signup', ['v1'])).toThrow(/v5.*v1.*v2/s);
  });

  test('accepts a flag that agrees with the path', () => {
    expect(parsePath('v1/auth/signup', ['v1'], 'v1').version).toBe('v1');
  });

  test('rejects a flag that disagrees with the path', () => {
    expect(() => parsePath('v1/auth/signup', ['v1'], 'v2')).toThrow(/v1.*v2/s);
  });

  test('uses the flag when the path has no version', () => {
    expect(parsePath('auth/signup', ['v1'], 'v2').version).toBe('v2');
  });
});

describe('versions', () => {
  test('lists the newest first, by number, then the next one', () => {
    expect(versionChoices(['v1', 'v10', 'v2'])).toEqual({
      existing: ['v10', 'v2', 'v1'],
      next: 'v11',
    });
  });

  test('starts at v1 when there are none', () => {
    expect(versionChoices([])).toEqual({ existing: [], next: 'v1' });
  });

  test.each(['v5', '1', 'latest', ''])('rejects %j and lists the choices', (version) => {
    expect(() => parseVersion(version, ['v1'])).toThrow(/v1.*v2/s);
  });
});

describe('parseMethod', () => {
  test.each([
    ['POST', 'post'],
    ['patch', 'patch'],
  ])('accepts %s', (text, method) => {
    expect(parseMethod(text)).toBe(method);
  });

  test('rejects a method the generator does not write', () => {
    expect(() => parseMethod('HEAD')).toThrow(/POST, GET, PUT, PATCH, DELETE/);
  });
});

describe('parseAccess', () => {
  test.each(['private', 'user'])('accepts %s', (access) => {
    expect(parseAccess(access)).toBe(access);
  });

  test('says public is not supported yet', () => {
    expect(() => parseAccess('public')).toThrow(/Public routes are not supported yet/);
  });

  test('rejects anything else', () => {
    expect(() => parseAccess('admin')).toThrow(/private.*user/);
  });
});

describe('parseStatus', () => {
  test.each([
    ['200', 'get', 200],
    ['200', 'post', 200],
    ['201', 'post', 201],
  ] as const)('accepts %s for %s', (text, method, status) => {
    expect(parseStatus(text, method)).toBe(status);
  });

  test.each([
    ['201', 'get'],
    ['201', 'patch'],
    ['204', 'post'],
    ['ok', 'post'],
  ] as const)('rejects %s for %s', (text, method) => {
    expect(() => parseStatus(text, method)).toThrow();
  });
});

describe('parseText', () => {
  test('trims', () => {
    expect(parseText('  Sign up. ', 'Summary')).toBe('Sign up.');
  });

  test.each(['', '   '])('rejects %j', (text) => {
    expect(() => parseText(text, 'Summary')).toThrow(/Summary/);
  });
});

describe('parseName', () => {
  test('accepts camelCase', () => {
    expect(parseName('createBand', [], 'v1')).toBe('createBand');
  });

  test.each(['CreateBand', 'create-band', 'create_band', '2fa', ''])(
    'rejects a name that is not camelCase: %j',
    (name) => {
      expect(() => parseName(name, [], 'v1')).toThrow(/camelCase/);
    },
  );

  test.each([
    ['a reserved word', 'delete'],
    ['a name the handler file already uses', 'route'],
    ['a name the route lists already use', 'userRoutes'],
    ['the name of the schema index file', 'index'],
  ])('rejects %s', (_, name) => {
    expect(() => parseName(name, [], 'v1')).toThrow(name);
  });

  test('rejects a name in use', () => {
    expect(() => parseName('login', ['login'], 'v1')).toThrow(/login/);
  });

  test('suggests adding the version to a name in use by an earlier one', () => {
    expect(() => parseName('login', ['login'], 'v2')).toThrow(/loginV2/);
  });
});

describe('suggestName', () => {
  test.each([
    ['auth/signup', 'signup'],
    ['auth/sign-up', 'signUp'],
    ['bands/{bandId}/members', 'members'],
    ['bands', undefined],
    ['bands/{bandId}', undefined],
    ['bands/members/{memberId}', undefined],
  ])('for %s: %s', (path, name) => {
    expect(suggestName(parsePath(path, ['v1']).segments)).toBe(name);
  });
});

describe('deriveRoute', () => {
  test.each([
    ['auth/signup', 'signup', 'auth/signup'],
    ['bands', 'createBand', 'bands/create-band'],
    ['bands/{bandId}', 'getBand', 'bands/get-band'],
    ['bands/{bandId}/members', 'listMembers', 'bands/members/list-members'],
    ['auth/sign-up', 'signUp', 'auth/sign-up'],
    ['signup', 'signup', 'signup'],
    ['auth/login', 'loginV2', 'auth/login/login-v2'],
  ])('%s named %s goes in %s', (path, name, file) => {
    const { folders, fileName } = deriveRoute(answers({ path, name }));
    expect([...folders, fileName].join('/')).toBe(file);
  });

  test('works out the URL, tag, parameters and schema prefix', () => {
    expect(
      deriveRoute(answers({ path: 'band-members/{bandId}/x/{memberId}', name: 'getMember' })),
    ).toMatchObject({
      path: '/band-members/{bandId}/x/{memberId}',
      tag: 'Band-members',
      params: ['bandId', 'memberId'],
      typeName: 'GetMember',
    });
  });

  test.each([
    ['post', true],
    ['put', true],
    ['patch', true],
    ['get', false],
    ['delete', false],
  ] as const)('%s has a body: %s', (method, hasBody) => {
    expect(deriveRoute(answers({ method })).hasBody).toBe(hasBody);
  });
});
