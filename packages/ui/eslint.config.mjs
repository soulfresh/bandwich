import react from '@bandwich/config-eslint/react';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  react,
  {
    files: ['*.config.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { module: 'writable', process: 'readonly', require: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // tsconfig's ".storybook" include does not match these files (tsc skips
    // dot-directories), so type-aware rules use the default project for them.
    files: ['.storybook/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['.storybook/*.ts', '.storybook/*.tsx'] },
      },
    },
  },
  { ignores: ['storybook-static/**'] },
);
