import { z } from 'zod';

export const HealthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AuthSessionRequestSchema = z.object({});
export type AuthSessionRequest = z.infer<typeof AuthSessionRequestSchema>;

export const AuthSessionResponseSchema = z.object({ userId: z.uuid() });
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const ErrorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
