import { z } from 'zod';

export const HealthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AuthSessionRequestSchema = z.object({ idToken: z.string().min(1) });
export type AuthSessionRequest = z.infer<typeof AuthSessionRequestSchema>;

export const AuthSessionResponseSchema = z.object({ userId: z.string().min(1) });
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const ErrorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
