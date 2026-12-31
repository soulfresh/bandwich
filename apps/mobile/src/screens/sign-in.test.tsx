import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { ApiError } from '@bandwich/api-client';
import { api } from '@/api';
import * as auth from '@/services/auth';
import RootLayout from '../../app/_layout';
import HomeScreen from './home';
import SignInScreen from './sign-in';

// The root layout imports it for Metro; Jest cannot parse CSS.
jest.mock('../../global.css', () => ({}));
// The two edges of the app: Firebase and the network.
jest.mock('@/services/auth', () => ({
  isSignInCancelled: jest.requireActual('@/services/auth').isSignInCancelled,
  isSignInSupported: jest.fn(),
  hasSignedInUser: jest.fn(),
  getFirebaseSession: jest.fn(),
  signInWithProvider: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock('@/api', () => ({ api: { login: jest.fn() } }));

const mocked = jest.mocked(auth);
const login = jest.mocked(api.login);
const userId = '0199aaaa-0000-7000-8000-000000000001';

const google = () => screen.findByRole('button', { name: /continue with google/i });
const renderApp = () =>
  renderRouter({ _layout: RootLayout, index: HomeScreen, 'sign-in': SignInScreen });

beforeEach(() => {
  mocked.isSignInSupported.mockReturnValue(true);
  mocked.hasSignedInUser.mockResolvedValue(false);
  mocked.getFirebaseSession.mockResolvedValue(null);
  mocked.signInWithProvider.mockResolvedValue(undefined);
  mocked.signOut.mockResolvedValue(undefined);
  login.mockResolvedValue({ userId });
});

test.each(['google', 'apple'] as const)(
  'signing in with %s logs in to the API and shows the user id',
  async (provider) => {
    await renderApp();
    const name = new RegExp(`continue with ${provider}`, 'i');
    await fireEvent.press(await screen.findByRole('button', { name }));
    expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
    expect(mocked.signInWithProvider).toHaveBeenCalledWith(provider);
  },
);

test('signing out returns to the sign-in screen', async () => {
  mocked.hasSignedInUser.mockResolvedValue(true);
  await renderApp();
  await fireEvent.press(await screen.findByRole('button', { name: /sign out/i }));
  expect(await google()).toBeEnabled();
  expect(mocked.signOut).toHaveBeenCalled();
});

test('a user Firebase remembers is logged in without a popup', async () => {
  mocked.hasSignedInUser.mockResolvedValue(true);
  await renderApp();
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
  expect(mocked.signInWithProvider).not.toHaveBeenCalled();
});

test('buttons are blocked while signing in', async () => {
  let finish = () => {};
  mocked.signInWithProvider.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await renderApp();
  await fireEvent.press(await google());
  expect(await google()).toBeDisabled();
  await act(async () => finish());
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
});

test('closing the popup shows no error', async () => {
  mocked.signInWithProvider.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
  await renderApp();
  await fireEvent.press(await google());
  expect(await google()).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(login).not.toHaveBeenCalled();
});

test('a Firebase user without an account is told so', async () => {
  login.mockRejectedValue(new ApiError(403, 'account_not_found', 'Account not found'));
  await renderApp();
  await fireEvent.press(await google());
  expect(await screen.findByText('No Bandwich account for this user.')).toBeTruthy();
});

test('any other failure asks the user to try again', async () => {
  login.mockRejectedValue(new TypeError('Failed to fetch'));
  await renderApp();
  await fireEvent.press(await google());
  expect(await screen.findByText('Could not sign in. Try again.')).toBeTruthy();
  expect(await google()).toBeEnabled();
});

test('failing to read the Firebase session does not stop a sign-in', async () => {
  mocked.getFirebaseSession.mockRejectedValue(new Error('internal-error'));
  await renderApp();
  await fireEvent.press(await google());
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
});

test('a failed sign-out keeps the user signed in', async () => {
  mocked.hasSignedInUser.mockResolvedValue(true);
  mocked.signOut.mockRejectedValue(new Error('storage unavailable'));
  await renderApp();
  await fireEvent.press(await screen.findByRole('button', { name: /sign out/i }));
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
});

test('where sign-in is unsupported the buttons are disabled and Firebase is not used', async () => {
  mocked.isSignInSupported.mockReturnValue(false);
  await renderApp();
  expect(await screen.findByText('Sign-in is only available on the web for now.')).toBeTruthy();
  expect(await google()).toBeDisabled();
  expect(mocked.hasSignedInUser).not.toHaveBeenCalled();
});
