import base from '@bandwich/config-eslint/base';
// PgTyped's output uses `any`.
export default [{ ignores: ['src/generated/**'] }, ...base];
