import { logger } from './logger.js';
import { requestContext } from './request-context.js';
import { withLogs } from './testing/logs.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('withLogs shows logs only while its callback runs', async () => {
  const log = jest.spyOn(console, 'debug').mockImplementation(() => {});
  const before = logger.level;

  await withLogs(() => logger.debug('shown'));
  expect(log).toHaveBeenCalledTimes(1);
  expect(logger.level).toBe(before);
});

test('withLogs restores the level when its callback fails', async () => {
  const before = logger.level;
  await expect(withLogs(() => Promise.reject(new Error('failed')))).rejects.toThrow('failed');
  expect(logger.level).toBe(before);
});

test('adds the details of the request being handled', async () => {
  const log = jest.spyOn(console, 'info').mockImplementation(() => {});
  const details = { requestId: 'r1', method: 'GET', path: '/songs' };

  await withLogs(() => requestContext.run(details, () => logger.info('inside')));
  await withLogs(() => logger.info('outside'));

  expect(log.mock.calls[0]?.join(' ')).toContain('requestId=r1 method=GET path=/songs');
  expect(log.mock.calls[1]?.join(' ')).not.toContain('requestId');
});
