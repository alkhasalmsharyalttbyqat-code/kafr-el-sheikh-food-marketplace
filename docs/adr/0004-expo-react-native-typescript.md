# ADR-0004: Expo + React Native + TypeScript for the customer app

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The customer app must ship on Android first and stay iOS-compatible, with one
codebase, OTA JavaScript fixes, and no paid store fees during development.

Expo (managed workflow, dev builds) plus React Native and TypeScript meets this
with a single team skill set and shared types with the backend.

| Alternative | Why rejected |
|---|---|
| Native Android + native iOS | Two codebases, two teams, slower iteration |
| Flutter | Different language; loses TypeScript sharing with web and backend types |
| PWA only | Weaker install/notification experience on Android |

- Positive: one codebase, OTA updates, shared types and tokens.
- Negative: native module constraints; must verify iOS compatibility continuously.
- Follow-up: no Android-only libraries; periodic iOS simulator checks (P8).
