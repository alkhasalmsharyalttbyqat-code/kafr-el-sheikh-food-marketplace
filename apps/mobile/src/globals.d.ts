/**
 * Expo inlines `process.env.EXPO_PUBLIC_*` at bundle time. React Native has no
 * Node globals, so the app declares only what it reads instead of pulling
 * `@types/node` (which would also make `Buffer` and `fs` look available).
 */
declare const process: {
  readonly env: Readonly<Record<string, string | undefined>>;
};
