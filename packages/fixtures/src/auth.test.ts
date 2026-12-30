import { authTokenFactory } from './auth.js';

describe('authTokenFactory', () => {
  test('google() builds identities that match the generated email and uid', () => {
    const token = authTokenFactory.google().build();

    expect(token.uid).toEqual(expect.any(String));
    expect(token.sub).toBe(token.uid);
    expect(token.firebase).toEqual({
      identities: { email: [token.email], 'google.com': [token.uid] },
      sign_in_provider: 'google.com',
    });
  });

  test('google() builds identities that match an email and uid passed in', () => {
    const token = authTokenFactory.google().build({ email: 'a@example.com', uid: 'auth-1' });

    expect(token).toMatchObject({ email: 'a@example.com', uid: 'auth-1', sub: 'auth-1' });
    expect(token.firebase.identities).toEqual({
      email: ['a@example.com'],
      'google.com': ['auth-1'],
    });
  });

  test('google() combines with other traits', () => {
    const token = authTokenFactory.unverified().google().build();

    expect(token.email_verified).toBe(false);
    expect(token.firebase.identities.email).toEqual([token.email]);
  });

  test('builds a Google token by default', () => {
    expect(authTokenFactory.build().firebase.sign_in_provider).toBe('google.com');
  });

  test('builds a name, email and picture by default', () => {
    expect(authTokenFactory.build()).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
      email_verified: true,
      picture: expect.any(String),
    });
  });

  test('withoutEmail() leaves the email out of the token and its identities', () => {
    const token = authTokenFactory.withoutEmail().build({ uid: 'auth-1' });

    expect(token.email).toBeUndefined();
    expect(token.email_verified).toBeUndefined();
    expect(token.firebase.identities).toEqual({ 'google.com': ['auth-1'] });
  });

  test('withoutName() leaves out only the name', () => {
    const token = authTokenFactory.withoutName().build();

    expect(token.name).toBeUndefined();
    expect(token.email).toEqual(expect.any(String));
    expect(token.picture).toEqual(expect.any(String));
  });

  test('withoutPicture() leaves out only the picture', () => {
    const token = authTokenFactory.withoutPicture().build();

    expect(token.picture).toBeUndefined();
    expect(token.name).toEqual(expect.any(String));
    expect(token.email).toEqual(expect.any(String));
  });

  test('the without traits combine', () => {
    const token = authTokenFactory.withoutEmail().withoutName().withoutPicture().build();

    expect([token.email, token.name, token.picture]).toEqual([undefined, undefined, undefined]);
    expect(token.uid).toEqual(expect.any(String));
  });

  test('does not put factory options on the token', () => {
    expect(authTokenFactory.google().build()).not.toHaveProperty('signInProvider');
  });
});
