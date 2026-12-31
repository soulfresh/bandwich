// Tests print no logs unless asked to. Values from the shell win:
//   LOG_LEVEL=debug pnpm --filter @bandwich/api test auth.test
process.env.LOG_LEVEL ??= 'silent';
process.env.LOG_FORMAT ??= 'pretty';
process.env.LOG_COLOR ??= process.env.CI ? 'false' : 'true';
