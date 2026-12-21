# ADR-0006: Arabic and RTL first, not as a translation layer

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The audience is Arabic-speaking; a late RTL retrofit breaks layout, icons, and
typography decisions and is expensive to unwind.

Arabic is the source language of the interface. Layout uses logical properties
(`start`/`end`), mirrored directional icons, and Arabic-first typography.

| Alternative | Why rejected |
|---|---|
| English-first with later translation | Rewrites every screen and every spacing decision |
| Bidirectional from day one with a full i18n framework | Extra dependency without a second locale requirement |

- Positive: correct layout from the first screen; consistent typography.
- Negative: contributors must learn RTL rules; visual review required.
- Follow-up: enforce `start`/`end` in lint/review; keep the i18n dictionary in `@kfs/shared`.
