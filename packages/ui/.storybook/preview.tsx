import { definePreview } from '@storybook/react-native-web-vite';
import '../global.css';

export default definePreview({
  addons: [],
  parameters: { layout: 'fullscreen' },
});
