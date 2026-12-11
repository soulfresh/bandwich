import { renderRouter, screen } from 'expo-router/testing-library';
import SignInScreen from '../../app/sign-in';

test('the sign-in route mounts', async () => {
  await renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  expect(await screen.findByTestId('sign-in-placeholder')).toBeTruthy();
});
