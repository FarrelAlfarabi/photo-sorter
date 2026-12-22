# 0002. Server-side allowance, photo-free ads, consent before upload

Status: accepted (2026-12-15, built for review)
Replaced by 0003.

## Decision
- The AI allowance (100 free photos a month, then trip pack photos) is counted on the server in SQL, per anonymous Supabase user. The app only shows it.
- Ads are banner only, non-personalized, no keywords, and only on screens with no personal photos.
- No photo leaves the phone before the user agrees to a consent text that names the AI provider. Demo mode needs no consent because nothing is sent.

## Why
- A count kept on the phone is easy to reset. SQL with row locks also stops two calls racing past the limit.
- Research: ads cannot pay for full trips, and the ad SDK must never learn photo content.
- App store rules and trust: users must know what is sent and to whom.

## Consequences
- Reinstalling gives a new anonymous user and a fresh free allowance. Acceptable for a demo; fix later with sign-in or device checks.
- Changing the free numbers means changing `quota.ts` and the SQL together. Tests cover both.
- Swapping Gemini for Claude Haiku: add `claudeModel()` in `model.ts` with tests and a `MODEL_PROVIDER` case in `runtime.ts`.
