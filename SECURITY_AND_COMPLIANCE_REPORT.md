# Security and Compliance Report

**Date:** 2026-12-05 · **Status:** Engineering assessment; not legal advice or compliance certification

## Existing safeguards and stated model

Repository security documentation describes zero broker-password handling, outbound-only local agent communication, pairing token protections, HMAC/replay controls, owner-scoped account access, local risk ceilings, and physical local confirmation for live trading. A compliance checklist explicitly requires qualified legal review before public billing/service expansion.

## Transformation risks

Provisioning and custody/funding workflows materially change the service model. Before building those flows, identify the operating entity and regulated provider, jurisdictions served, who holds or transmits customer funds, KYC/AML and sanctions-screening responsibilities, client disclosures, dispute handling, data-retention rules, and security incident owners. The repository alone cannot establish legal authority or licensing status.

## Guardrails

- Do not store broker trading passwords in the cloud application.
- Keep secrets in a dedicated secret manager; never commit them.
- Enforce authenticated user ownership and provider-side identity on every operation.
- Treat provider callbacks/status queries as authoritative; use idempotency, replay protection, audit records and reconciliation.
- Keep real/demo accounts and balances distinct; retain unknown classifications as unknown.
- Do not enable real-money functions or deploy them before written provider, compliance, security and release approval.

This report is an engineering risk inventory, not a determination of regulatory status.
