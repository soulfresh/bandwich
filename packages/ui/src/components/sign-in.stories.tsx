import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { SignIn } from './sign-in';

const meta = {
  title: 'Auth/SignIn',
  component: SignIn,
  args: { onGoogle: () => {}, onApple: () => {} },
} satisfies Meta<typeof SignIn>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Loading: Story = { args: { loading: true } };
export const Error: Story = { args: { error: 'Could not sign in. Try again.' } };
export const Unavailable: Story = {
  args: { disabled: true, notice: 'Sign-in is only available on the web for now.' },
};
