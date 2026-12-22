# 0003. Phone only: no Gemini, no server, no ads

Status: accepted (2026-12-22, Farrel: the app must be free and use no Gemini at all). Replaces 0002 and the optional AI part of 0001.

## Decision
- All sorting runs on the phone with TinyCLIP ViT-8M-16 (MIT) and YOLOX-Nano (Apache 2.0).
- The Gemini, Supabase, allowance, consent, trip pack and ad code is removed. It stays in git history.
- The internet permission is blocked in `app.json`.

## Why
- Running cost is zero, so the app can be free.
- Users can check the privacy promise themselves: Android shows no network access.

## Consequences
- The app is about 30 MB bigger, and sorting speed depends on the phone.
- Ads later would need the internet permission back. That would break the promise above, so it needs a new decision.
