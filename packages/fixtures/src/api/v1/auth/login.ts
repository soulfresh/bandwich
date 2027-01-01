import type { LoginResponseSchema } from '@bandwich/api-schemas';
import { Factory } from 'fishery';
import type { z } from 'zod';
import { userFactory } from '../../../db/users.js';

export const loginResponseFactory = Factory.define<z.input<typeof LoginResponseSchema>>(() => {
  const user = userFactory.build();
  return {
    userId: user.id,
  };
});
