import expo from 'eslint-config-expo/flat.js';
import react from '@bandwich/config-eslint/react';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  expo,
  react,
  // eslint-plugin-react 7.37 auto-detection calls context.getFilename(), removed in ESLint 10.
  { settings: { react: { version: '19.3' } } },
  { files: ['*.config.js'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  { ignores: ['dist/**', '.expo/**', 'expo-env.d.ts'] },
);
