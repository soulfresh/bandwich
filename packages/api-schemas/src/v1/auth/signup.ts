import { z } from 'zod';

export const SignupRequestSchema = z.object({});
export type SignupRequest = z.infer<typeof SignupRequestSchema>;

export const SignupResponseSchema = z.object({});
export type SignupResponse = z.infer<typeof SignupResponseSchema>;
