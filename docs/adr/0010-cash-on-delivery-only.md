# ADR-0010: Cash on delivery only at launch

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Online card payments require a payment provider, KYC, fees, and reconciliation —
all of which conflict with the zero-cost launch and add failure modes before product
fit is proven.

Orders are paid in cash to the restaurant on delivery. No card data is collected.

| Alternative | Why rejected |
|---|---|
| Card payments at launch | Paid provider, compliance burden, chargebacks |
| Wallet / prepaid credits | Custody of customer money, refunds, regulation |

- Positive: no payment cost, no PCI scope, simple reconciliation.
- Negative: no prepayment guarantee; no-show risk is handled operationally.
- Follow-up: keep order/payment fields extensible for a future provider (no implementation now).
