import base from '@kfs/eslint-config';

export default [
  ...base,
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/node_modules/**',
      'packages/db-types/src/database.types.ts',
    ],
  },
];
