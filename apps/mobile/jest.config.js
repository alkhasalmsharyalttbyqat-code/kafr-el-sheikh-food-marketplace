module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['<rootDir>/src/**/*.test.ts', '<rootDir>/src/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  // pnpm links packages under node_modules/.pnpm, so React Native and Expo
  // packages must be allowed through the transform despite the node_modules path.
  transformIgnorePatterns: ['node_modules/(?!(.pnpm|@react-native|react-native|expo|@expo))'],
};
