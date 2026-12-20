# Applications

Application shells are created in their own phases, on top of the P0 foundation:

| App | Stack | Phase |
|---|---|---|
| `apps/mobile` | Expo + React Native + TypeScript (Android first, iOS-compatible) | P8 |
| `apps/web` | React + Vite + TypeScript (merchant + admin console) | P6 / P7 |

Both consume `@kfs/design-tokens` and `@kfs/shared`. No screen is built before its
phase is authorized.
