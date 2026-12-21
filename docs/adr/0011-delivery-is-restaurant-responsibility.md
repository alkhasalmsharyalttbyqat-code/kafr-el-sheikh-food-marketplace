# ADR-0011: Delivery is the restaurant's responsibility

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

A platform-owned fleet needs dispatch, driver onboarding, live tracking, and
insurance — a second product, not a first release.

Each restaurant defines the zones it serves, its delivery fee, minimum order, and
ETA, and delivers with its own staff. The platform records the promise, not the fleet.

| Alternative | Why rejected |
|---|---|
| Platform fleet at launch | Operational and legal weight far beyond P0–P10 |
| Third-party delivery API | Paid service, unavailable in the target city |

- Positive: no fleet cost, simpler liability, faster launch.
- Negative: delivery quality varies by restaurant; needs review tooling later.
- Follow-up: optional driver location sharing is deferred and consent-based (ADR-0040).
