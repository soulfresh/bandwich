import { fireEvent, render, screen } from '@testing-library/react-native';
import { SignIn } from '../components/sign-in';

describe('SignIn', () => {
  test('renders both provider buttons and fires callbacks', async () => {
    const onGoogle = jest.fn();
    const onApple = jest.fn();
    await render(<SignIn onGoogle={onGoogle} onApple={onApple} />);
    await fireEvent.press(screen.getByRole('button', { name: /continue with google/i }));
    await fireEvent.press(screen.getByRole('button', { name: /continue with apple/i }));
    expect(onGoogle).toHaveBeenCalledTimes(1);
    expect(onApple).toHaveBeenCalledTimes(1);
  });

  test('loading disables both buttons and shows a spinner', async () => {
    const onGoogle = jest.fn();
    await render(<SignIn onGoogle={onGoogle} onApple={jest.fn()} loading />);
    const google = screen.getByRole('button', { name: /continue with google/i });
    expect(google).toBeDisabled();
    expect(screen.getByRole('button', { name: /continue with apple/i })).toBeDisabled();
    await fireEvent.press(google);
    expect(onGoogle).not.toHaveBeenCalled();
    expect(screen.getByTestId('sign-in-spinner')).toBeTruthy();
  });

  test('error renders the message', async () => {
    await render(<SignIn onGoogle={jest.fn()} onApple={jest.fn()} error="Something broke" />);
    expect(screen.getByText('Something broke')).toBeTruthy();
    expect(screen.queryByTestId('sign-in-spinner')).toBeNull();
  });
});
