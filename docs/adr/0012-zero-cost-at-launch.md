# ADR-0012: Zero-cost at launch

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The project must prove demand before incurring recurring cost. Every architectural
choice must fit inside free tiers, and no paid capability may be switched on silently.

Free tiers, open-source libraries, local tooling, and static hosting only. Any paid
service requires explicit, separate owner approval. Quality and security are never
traded for cost.

| Alternative | Why rejected |
|---|---|
| Start on paid plans for headroom | Recurring cost before validation |
| Ignore limits and upgrade when needed | Uncontrolled spend, surprise invoices |

- Positive: $0 monthly cost; forces efficient design.
- Negative: hard limits (egress, storage, project pausing) and no automatic backups.
- Follow-up: usage monitoring (P7), CI guard, documented upgrade thresholds.
