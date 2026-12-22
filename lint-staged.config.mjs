import path from 'node:path';
import process from 'node:process';

// ESLint's import resolver reads tsconfig relative to the cwd, so run it from
// the workspace that owns each file (apps/*, packages/*) or the repo root.
const root = process.cwd();
const q = (s) => JSON.stringify(s);

function eslintCommands(files) {
  const groups = new Map();
  for (const file of files) {
    const rel = path.relative(root, file);
    const [top, name] = rel.split(path.sep);
    const dir = (top === 'apps' || top === 'packages') && name ? path.join(top, name) : '.';
    groups.set(dir, [...(groups.get(dir) ?? []), file]);
  }
  return [...groups].map(
    ([dir, list]) =>
      `pnpm -C ${q(dir)} exec eslint --fix --no-warn-ignored ${list.map(q).join(' ')}`,
  );
}

export default {
  '*.{js,cjs,mjs,ts,tsx}': (files) => [
    ...eslintCommands(files),
    `prettier --write ${files.map(q).join(' ')}`,
  ],
  '*.{json,md,yml,yaml,css}': ['prettier --write'],
  // Migration safety lint; squawk finds .squawk.toml by walking up from cwd.
  'packages/db/migrations/*.sql': ['squawk'],
};
