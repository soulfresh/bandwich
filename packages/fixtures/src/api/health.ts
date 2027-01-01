import type { HealthResponseSchema } from '@bandwich/api-schemas';
import { Factory } from 'fishery';
import type { z } from 'zod';

export const healthResponseFactory = Factory.define<z.input<typeof HealthResponseSchema>>(() => ({
  status: 'ok',
}));
