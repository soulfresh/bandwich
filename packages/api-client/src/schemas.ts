import { z } from 'zod';

export const HealthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AuthSessionRequestSchema = z.object({});
export type AuthSessionRequest = z.infer<typeof AuthSessionRequestSchema>;

export const AuthStatusSchema = z.enum(['found', 'new', 'invited', 'changed', 'mismatched']).meta({
  description: [
    '- found: A user with the given `auth_id` and `email` was found',
    '- new: No user could be found with the given `auth_id`',
    "- invited: A user was found with the given email but they don't have an `auth_id` set yet, indicating they are invited but have never signed in.",
    '- changed: A user with the given `auth_id` was found but the `email` was different. This may mean the user changed their email in the auth service.',
    '- mismatched: A user was found with the given email but they already have an `auth_id` that does not match the provided `auth_id`. This indicates an error or a security issue such as someone trying to enumerate accounts.',
  ].join('\n'),
});

/**
 * The status of a user from the `/auth/session` endpoint. Used to determine if
 * the user was an existing user, an invited user or a new user.
 */
export type AuthStatus = z.infer<typeof AuthStatusSchema>;

export const AuthSessionResponseSchema = z.object({ userId: z.uuid() });
// export const AuthSessionResponseSchema = z.discriminatedUnion('status', [
// z.object({ status: z.literal(AuthStatusSchema.enum.found), userId: z.uuid() }),
// z.object({ status: z.literal(AuthStatusSchema.enum.invited), userId: z.uuid() }),
// // TODO Should this return tue userId eventually?
// z.object({ status: z.literal(AuthStatusSchema.enum.new) }),
// // TODO What to do with this? Should this return the userId? Figure out when
// // we implement the route.
// z.object({ status: z.literal(AuthStatusSchema.enum.changed) }),
// z.object({ status: z.literal(AuthStatusSchema.enum.mismatched) }),
// ]);
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const ErrorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
