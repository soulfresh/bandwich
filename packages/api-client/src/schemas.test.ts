import { AuthSessionResponseSchema, ErrorEnvelopeSchema } from './schemas.js';

describe('schemas', () => {
  test('AuthSessionResponse found and invited require a userId', () => {
    const userId = crypto.randomUUID();
    expect(AuthSessionResponseSchema.parse({ status: 'found', userId })).toEqual({
      userId,
      status: 'found',
    });
    expect(AuthSessionResponseSchema.parse({ status: 'invited', userId })).toEqual({
      userId,
      status: 'invited',
    });
    expect(AuthSessionResponseSchema.safeParse({}).success).toBe(false);
  });

  test('AuthSessionResponse does not leak userId for `mismatched` lookups', () => {
    const userId = crypto.randomUUID();
    expect(AuthSessionResponseSchema.parse({ status: 'mismatched', userId })).toEqual({
      status: 'mismatched',
      // userId should be dropped
    });
  });

  test('ErrorEnvelope has error.code and error.message', () => {
    const ok = ErrorEnvelopeSchema.parse({ error: { code: 'not_found', message: 'nope' } });
    expect(ok.error.code).toBe('not_found');
    expect(ErrorEnvelopeSchema.safeParse({ error: { code: 'x' } }).success).toBe(false);
  });
});
