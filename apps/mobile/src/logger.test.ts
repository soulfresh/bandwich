import type { Logger } from '@bandwich/logger';

/** A fresh copy of the logger, which reads the platform once. */
function load(os: 'ios' | 'android' | 'web') {
  let logger!: Logger;
  jest.isolateModules(() => {
    jest.requireActual('react-native').Platform.OS = os;
    ({ logger } = jest.requireActual('./logger'));
  });
  logger.level = 'debug';
  return logger;
}

let info: jest.SpyInstance;

beforeEach(() => {
  info = jest.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test.each(['ios', 'android'] as const)('gives the %s console one readable string', (os) => {
  load(os).info('Loaded', { id: 7, title: undefined }, 'done');
  expect(info.mock.calls).toEqual([
    [expect.stringContaining('Loaded {\n  "id": 7,\n  "title": "[undefined]"\n} done')],
  ]);
});

test('leaves objects for the browser console to expand', () => {
  load('web').info('Loaded', { id: 7 }, 'done');
  expect(info.mock.calls).toEqual([[expect.stringContaining('Loaded %o done'), { id: 7 }]]);
});
