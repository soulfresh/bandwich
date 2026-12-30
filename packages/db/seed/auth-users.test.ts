import { planAuthSync, toAuthImports, type AuthUserRow } from './auth-users.js';

const row = (over: Partial<AuthUserRow> = {}): AuthUserRow => ({
  auth_id: 'sam',
  email: 'sam@example.com',
  first_name: 'Sam',
  last_name: 'Rivera',
  ...over,
});

describe('toAuthImports', () => {
  test('uses auth_id as the uid and links Google by default', () => {
    expect(toAuthImports([row()], [])).toEqual([
      {
        uid: 'sam',
        email: 'sam@example.com',
        emailVerified: true,
        displayName: 'Sam Rivera',
        providerData: [
          {
            providerId: 'google.com',
            uid: 'google-sam',
            email: 'sam@example.com',
            displayName: 'Sam Rivera',
          },
        ],
      },
    ]);
  });

  test('links the providers the seed file gives for the same auth_id', () => {
    const [sam, jordan] = toAuthImports(
      [row(), row({ auth_id: 'jordan' })],
      [
        { auth_id: 'jordan', providers: ['google', 'apple'] },
        { auth_id: 'sam', providers: ['apple'] },
      ],
    );
    expect(sam?.providerData.map((p) => p.uid)).toEqual(['apple-sam']);
    expect(jordan?.providerData.map((p) => p.providerId)).toEqual(['google.com', 'apple.com']);
  });

  test('leaves a missing last name out of the display name', () => {
    expect(toAuthImports([row({ last_name: null })], [])[0]?.displayName).toBe('Sam');
  });
});

describe('planAuthSync', () => {
  const [sam] = toAuthImports([row()], []) as [ReturnType<typeof toAuthImports>[number]];

  test('imports users the emulator does not have', () => {
    expect(planAuthSync([sam], [])).toEqual({ toDelete: [], toImport: [sam] });
  });

  test('leaves unchanged users alone, so they stay signed in', () => {
    expect(planAuthSync([sam], [sam])).toEqual({ toDelete: [], toImport: [] });
  });

  test('keeps the account the emulator linked itself when the provider is the same', () => {
    const signedUp = { ...sam, providerData: [{ providerId: 'google.com', uid: '8675309' }] };
    expect(planAuthSync([sam], [signedUp])).toEqual({ toDelete: [], toImport: [] });
  });

  test('replaces a user whose providers changed', () => {
    const [both] = toAuthImports([row()], [{ auth_id: 'sam', providers: ['apple', 'google'] }]);
    expect(planAuthSync([both!], [sam])).toEqual({ toDelete: ['sam'], toImport: [both] });
  });

  test('replaces a user whose email changed', () => {
    const renamed = { ...sam, email: 'new@example.com' };
    expect(planAuthSync([renamed], [sam])).toEqual({ toDelete: ['sam'], toImport: [renamed] });
  });

  test('ignores emulator users that are not in the database', () => {
    expect(planAuthSync([], [sam])).toEqual({ toDelete: [], toImport: [] });
  });
});
