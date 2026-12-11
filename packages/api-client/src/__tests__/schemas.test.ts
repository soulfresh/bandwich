import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
  HealthResponseSchema,
} from '../schemas.js';

describe('schemas', () => {
  test('HealthResponse accepts { status: "ok" } only', () => {
    expect(HealthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
    expect(HealthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
  });

  test('AuthSessionRequest requires a non-empty idToken', () => {
    expect(AuthSessionRequestSchema.parse({ idToken: 'abc' })).toEqual({ idToken: 'abc' });
    expect(AuthSessionRequestSchema.safeParse({ idToken: '' }).success).toBe(false);
    expect(AuthSessionRequestSchema.safeParse({}).success).toBe(false);
  });

  test('AuthSessionResponse requires userId', () => {
    expect(AuthSessionResponseSchema.parse({ userId: 'u1' })).toEqual({ userId: 'u1' });
    expect(AuthSessionResponseSchema.safeParse({}).success).toBe(false);
  });

  test('ErrorEnvelope has error.code and error.message', () => {
    const ok = ErrorEnvelopeSchema.parse({ error: { code: 'not_found', message: 'nope' } });
    expect(ok.error.code).toBe('not_found');
    expect(ErrorEnvelopeSchema.safeParse({ error: { code: 'x' } }).success).toBe(false);
  });
});
