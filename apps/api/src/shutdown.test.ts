import { logger } from './logger.js';
import { createShutdown } from './shutdown.js';

const setup = () => {
  const events: string[] = [];
  let finishRequests: (error?: Error) => void = () => {};
  const server = {
    close: jest.fn((callback: (error?: Error) => void) => {
      events.push('server closing');
      finishRequests = callback;
    }),
  };
  const pool = {
    end: jest.fn(async () => {
      events.push('pool ended');
    }),
  };
  const exit = jest.fn();
  const shutdown = createShutdown({ server, pool, deadlineMs: 8000, exit });
  return { events, server, pool, exit, shutdown, finishRequests: (e?: Error) => finishRequests(e) };
};

describe('createShutdown', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    process.exitCode = undefined;
  });

  test('ends the pool only after in-flight requests finish', async () => {
    const { events, exit, shutdown, finishRequests } = setup();
    const done = shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(1000);
    expect(events).toEqual(['server closing']);

    finishRequests();
    await done;
    expect(events).toEqual(['server closing', 'pool ended']);
    expect(exit).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  test('ignores repeated signals', async () => {
    const { server, pool, shutdown, finishRequests } = setup();
    const first = shutdown('SIGTERM');
    const second = shutdown('SIGINT');
    finishRequests();
    await Promise.all([first, second]);
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(pool.end).toHaveBeenCalledTimes(1);
  });

  test('forces a non-zero exit when requests outlast the deadline', async () => {
    const { pool, exit, shutdown } = setup();
    void shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(7999);
    expect(exit).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(pool.end).not.toHaveBeenCalled();
  });

  test('logs a forced exit before it exits, or the line would be lost', async () => {
    const error = jest.spyOn(logger, 'error').mockImplementation(() => {});
    const { exit, shutdown } = setup();
    void shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(8000);

    expect(error.mock.calls).toEqual([[expect.stringContaining('forcing exit')]]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(error.mock.invocationCallOrder[0]).toBeLessThan(exit.mock.invocationCallOrder[0]!);
  });

  test('still ends the pool and reports failure when the server fails to close', async () => {
    const { pool, shutdown, finishRequests } = setup();
    const done = shutdown('SIGTERM');
    finishRequests(new Error('not running'));
    await done;
    expect(pool.end).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(1);
  });

  test('reports failure when the pool fails to end', async () => {
    const { pool, shutdown, finishRequests } = setup();
    pool.end.mockRejectedValueOnce(new Error('end failed'));
    const done = shutdown('SIGTERM');
    finishRequests();
    await done;
    expect(process.exitCode).toBe(1);
  });
});
