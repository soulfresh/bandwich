import { ErrorEnvelopeSchema } from './schemas.js';

describe('schemas', () => {
  test('ErrorEnvelope has error.code and error.message', () => {
    const ok = ErrorEnvelopeSchema.parse({ error: { code: 'not_found', message: 'nope' } });
    expect(ok.error.code).toBe('not_found');
    expect(ErrorEnvelopeSchema.safeParse({ error: { code: 'x' } }).success).toBe(false);
  });
});
