import type { SignupResponseSchema } from '@bandwich/api-schemas';
import { Factory } from 'fishery';
import type { z } from 'zod';

export const signupResponseFactory = Factory.define<z.input<typeof SignupResponseSchema>>(
  () => ({}),
);
