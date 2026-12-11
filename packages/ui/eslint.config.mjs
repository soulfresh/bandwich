import react from '@bandwich/config-eslint/react';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  react,
  {
    files: ['*.config.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { module: 'writable', require: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  { ignores: ['storybook-static/**'] },
);
