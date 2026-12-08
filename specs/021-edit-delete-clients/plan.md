# Implementation Plan: Edit and Delete Clients

**Spec**: [spec.md](spec.md) · **Date**: 2026-12-08 · No migration, no new dependencies.

- `PATCH /api/customers/:slug` `{ name, email? }` (coach). Email changes the sign-in (409
  `email_taken`); the name does not change the slug.
- `DELETE /api/customers/:slug` `{ confirm: <client name> }` (coach). Order, so a retry can
  finish a half-done deletion: files, registrations (by client or sign-in email), sign-in
  (removes assistant memory), per-client tables, client row (cascades messages, welcome,
  onboarding).
- Access emails resent from a registration go to the client's current sign-in email.
- UI: one coach-only card on the client page.
