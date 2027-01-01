import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { FirebaseError } from 'firebase/app';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Platform } from 'react-native';
import { mockApi } from '@bandwich/fixtures/msw';
import { server } from '@/testing/api-server';
import { firebaseAuth } from '@/testing/firebase-auth';
import RootLayout from '../../app/_layout';
import HomeScreen from './home';
import SignInScreen from './sign-in';

// The root layout imports it for Metro; Jest cannot parse CSS.
jest.mock('../../global.css', () => ({}));

const userId = '0199aaaa-0000-7000-8000-000000000001';

const popupClosed = new FirebaseError('auth/popup-closed-by-user', 'Popup closed');

const google = () => screen.findByRole('button', { name: /continue with google/i });
const renderApp = () =>
  renderRouter({ _layout: RootLayout, index: HomeScreen, 'sign-in': SignInScreen });

beforeEach(() => {
  firebaseAuth.signedOut();
  server.use(mockApi.login({ userId }));
});

test.each([
  ['google', 'google.com'],
  ['apple', 'apple.com'],
])('signing in with %s logs in to the API and shows the user id', async (provider, providerId) => {
  await renderApp();
  const name = new RegExp(`continue with ${provider}`, 'i');
  await fireEvent.press(await screen.findByRole('button', { name }));
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
  expect(signInWithPopup).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ providerId }),
  );
});

test('signing out returns to the sign-in screen', async () => {
  firebaseAuth.signedIn();
  await renderApp();
  await fireEvent.press(await screen.findByRole('button', { name: /sign out/i }));
  expect(await google()).toBeEnabled();
  expect(signOut).toHaveBeenCalled();
});

test('a user Firebase remembers is logged in without a popup', async () => {
  firebaseAuth.signedIn();
  await renderApp();
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
  expect(signInWithPopup).not.toHaveBeenCalled();
});

test("the API gets the signed-in user's token", async () => {
  const user = firebaseAuth.signedIn();
  const sent = new Promise<string | null>((resolve) =>
    server.events.on('request:start', ({ request }) =>
      resolve(request.headers.get('authorization')),
    ),
  );
  await renderApp();
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
  expect(await sent).toBe(`Bearer ${await user.getIdToken()}`);
});

test('buttons are blocked while signing in', async () => {
  let finish = () => {};
  jest
    .mocked(signInWithPopup)
    .mockReturnValueOnce(new Promise((_, reject) => (finish = () => reject(popupClosed))));
  await renderApp();
  await fireEvent.press(await google());
  expect(await google()).toBeDisabled();
  await act(async () => finish());
  expect(await google()).toBeEnabled();
});

test('closing the popup shows no error', async () => {
  jest.mocked(signInWithPopup).mockRejectedValueOnce(popupClosed);
  await renderApp();
  await fireEvent.press(await google());
  // The API would accept a login, which would leave this screen.
  expect(await google()).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a Firebase user without an account is told so', async () => {
  server.use(mockApi.login.error(403, 'account_not_found'));
  await renderApp();
  await fireEvent.press(await google());
  expect(await screen.findByText('No Bandwich account for this user.')).toBeTruthy();
});

test('any other failure asks the user to try again', async () => {
  server.use(mockApi.login.networkError());
  await renderApp();
  await fireEvent.press(await google());
  expect(await screen.findByText('Could not sign in. Try again.')).toBeTruthy();
  expect(await google()).toBeEnabled();
});

test('failing to read the Firebase session does not stop a sign-in', async () => {
  const user = firebaseAuth.signedIn();
  jest.spyOn(user, 'getIdTokenResult').mockRejectedValue(new Error('internal-error'));
  await renderApp();
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
});

test('a failed sign-out keeps the user signed in', async () => {
  firebaseAuth.signedIn();
  jest.mocked(signOut).mockRejectedValueOnce(new Error('storage unavailable'));
  await renderApp();
  await fireEvent.press(await screen.findByRole('button', { name: /sign out/i }));
  expect(await screen.findByText(new RegExp(userId))).toBeTruthy();
});

test('where sign-in is unsupported the buttons are disabled and Firebase is not used', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  firebaseAuth.signedIn();
  await renderApp();
  expect(await screen.findByText('Sign-in is only available on the web for now.')).toBeTruthy();
  expect(await google()).toBeDisabled();
});
