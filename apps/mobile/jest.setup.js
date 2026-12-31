// Tests print no logs unless asked to. A value from the shell wins:
//   LOG_LEVEL=debug pnpm --filter @bandwich/mobile test sign-in
process.env.LOG_LEVEL ??= 'silent';
