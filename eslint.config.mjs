import base from '@kfs/eslint-config';

export default [
  ...base,
  {
    ignores: ['**/dist/**', '**/coverage/**', '**/.turbo/**', '**/node_modules/**'],
  },
];
