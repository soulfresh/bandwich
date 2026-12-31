import { z } from 'zod';

export const LoginRequestSchema = z.object({});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResponseSchema = z.object({ userId: z.uuid() });
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
