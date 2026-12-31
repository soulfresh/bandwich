import { inspect } from 'node:util';
import { createLogger, isLogLevel } from '@bandwich/logger';
import { requestContext } from './request-context.js';

const { LOG_LEVEL, LOG_FORMAT, LOG_COLOR } = process.env;

const colors = LOG_COLOR === 'true';

/**
 * The API's logger. With nothing set it writes JSON at `info`, which is what a
 * deployed API needs; `.env.development` asks for readable, coloured output.
 * Lines logged while handling a request include that request's details.
 */
export const logger = createLogger({
  level: isLogLevel(LOG_LEVEL) ? LOG_LEVEL : 'info',
  format: LOG_FORMAT === 'pretty' ? 'pretty' : 'json',
  colors,
  context: () => requestContext.getStore(),
  // Node's console stops at two levels, and drops colours when it is piped.
  inspect: (value) => inspect(value, { depth: null, colors }),
});
