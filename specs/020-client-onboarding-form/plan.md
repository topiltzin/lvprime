# Implementation Plan: New-Client Onboarding Form

**Spec**: [spec.md](spec.md) · **Date**: 2026-12-08

Written together with tasks.md at implementation time; same stack as specs/019 (vanilla JS +
Node API + Supabase), no new dependencies.

## Decisions

- **Storage**: new table `client_onboarding`, one row per client who owes or sent the form
  (`customer_slug` PK, cascade on delete). "Owes the form" = row with `completed_at` null.
  Clients with no row are never asked, so existing clients are unaffected and a missing
  table never locks anyone out. `registrations.client_slug` records who was added.
- **Row creation**: whenever the coach gives sign-in access (by hand or from a registration).
- **Enforcement**: server-side in `access.js` (403 `onboarding_required`); the page reads
  `onboardingRequired` from the session.
- **Invitation**: email with a random temporary password and the sign-in link; the existing
  forced password change runs before the form.
- **Questions**: one definition in `src/lib/onboarding.js`, used by the page, the server and
  the coach view. PAR-Q text from the coach's PDF (DOC-20261010-WA0033), Spanish translated.
- **Legacy link questionnaire** (specs/019): removed; stored answers stay readable.
- **Privacy**: answers only on coach routes, never in emails, logs or the chat assistant.

## API

| Method and path | Who | Purpose |
|---|---|---|
| GET /api/onboarding | client | what to ask (name, whether age/gender are known) |
| POST /api/onboarding | client | send the form (409 `already_completed`) |
| GET /api/customers/:slug/onboarding | coach | status, answers, notes |
| PUT /api/customers/:slug/onboarding/notes | coach | save initial notes |
| DELETE /api/customers/:slug/onboarding | coach | delete answers, or stop asking |
| POST /api/registrations/:id/client | coach | add the paid client and email the invitation |
