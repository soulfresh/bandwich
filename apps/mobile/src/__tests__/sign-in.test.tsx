import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import SignInScreen from '../../app/sign-in';

test('the sign-in route mounts the shared SignIn component', async () => {
  await renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  expect(await screen.findByRole('button', { name: /continue with google/i })).toBeTruthy();
  expect(screen.getByRole('button', { name: /continue with apple/i })).toBeTruthy();
});

test('pressing a provider button does not crash while sign-in is unimplemented', async () => {
  await renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  await fireEvent.press(await screen.findByRole('button', { name: /continue with google/i }));
  expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
});
