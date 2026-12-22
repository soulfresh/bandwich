import base from '@bandwich/config-eslint/base';
import { defineConfig } from 'eslint/config';

// Lints files outside the packages that have their own config: the root
// *.mjs configs and packages/config-*. Run by the lint:root Turbo task.
// .claude/ holds vendored skill files, which Prettier skips as well.
export default defineConfig({ ignores: ['.claude/**'] }, base);
