import type { Auth } from 'firebase/auth';

jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(() => ({})),
  connectAuthEmulator: jest.fn(),
}));

/** A fresh copy of the module, which remembers its Auth instance. */
function load() {
  let getFirebaseAuth!: () => Auth;
  let connect!: jest.Mock;
  jest.isolateModules(() => {
    ({ getFirebaseAuth } = jest.requireActual('./firebase'));
    connect = jest.requireMock('firebase/auth').connectAuthEmulator;
  });
  return { getFirebaseAuth, connect };
}

afterEach(() => {
  delete process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
});

test('connects to the emulator once when its URL is set', () => {
  process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_URL = 'http://127.0.0.1:9099';
  const { getFirebaseAuth, connect } = load();
  expect(getFirebaseAuth()).toBe(getFirebaseAuth());
  expect(connect).toHaveBeenCalledTimes(1);
  expect(connect).toHaveBeenCalledWith(expect.anything(), 'http://127.0.0.1:9099');
});

test('uses real Firebase when the emulator URL is not set', () => {
  const { getFirebaseAuth, connect } = load();
  getFirebaseAuth();
  expect(connect).not.toHaveBeenCalled();
});
