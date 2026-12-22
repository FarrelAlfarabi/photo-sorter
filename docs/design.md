# Design note: Photo Sorter

Edge: one tap turns a messy camera roll into clean trip albums. Then sort any trip by a plain request. On-device first, AI only where it adds something, cheap enough for a free tier.

## Flow
1. **Scan (phone only, free).** Latest 500 photos. Time, GPS, fingerprint (dHash), sharpness and crispness for each.
2. **Trips and junk (phone only).** Trips by time gap and place jump. Junk: screenshots, blurry, duplicates (sharpest of a burst kept). Suggest-only; Android confirms deletes. Junk goes in no group and no album, and the result screen says how many were left out.
3. **Sort a trip by request.**
   - "By day" is answered on the phone with no AI.
   - Anything else needs descriptions. The app asks for consent once (names Google Gemini, says what is sent, can be turned off in Settings).
   - Only new photos are described. Junk is never sent. Only the best shot of a burst is sent; its burst mates are left out.
   - Each sent photo is a 512px JPEG. Re-encoding drops EXIF, so no GPS leaves the phone.
   - Descriptions are saved on the phone. Re-sorting sends text only and costs no photo allowance.
   - If the AI sort fails, a free offline word match runs instead. Photos without a description land in "Not sure".
4. **Albums.** One album per group, photos copied (never moved). Undo removes the albums the app made.

## Money and limits
- 100 free AI photos per install per month. A trip pack adds 2,000 photos that never expire and turns ads off.
- Sorts capped at 50 per day per install (they are text only and cheap, the cap stops abuse).
- Banner ads, non-personalized only, no keywords. Shown only where no personal photo is on screen (home, and the waiting card). Never next to the user's photos.
- These numbers are guesses to test. They live in `supabase/functions/_shared/quota.ts` and the matching SQL.

## Code map
- `src/core/`: pure rules (trips, analysis, cleanup, describe plan, offline sort, albums, ads, consent, cache). Fully tested.
- `src/ai/`: app side of the AI server, plus `demoAiClient` for no-server runs. Tested with fake fetch.
- `src/app/`: the sort-a-trip flow and backend config. Tested.
- `src/device/`: phone access (library, previews, albums, storage, ads, sign-in). Thin, needs a real device.
- `src/ui/`: screens. Thin; logic lives above.
- `supabase/functions/_shared/`: handlers, quota, model swap point (`model.ts`), store. Tested.
- `supabase/functions/{describe,sort,usage}`: deployable entry points.
- `supabase/migrations/`: tables, RLS and allowance functions. Tested against in-memory Postgres (PGlite).

## Known gaps (be honest)
- Never run on a real phone. Blur threshold (100) and hash distance (6) are untuned guesses.
- Trip pack billing (Google Play) is not built. The server side (`add_trip_pack`, idempotent per purchase token) is ready; it needs a function that verifies the Play purchase token with Google first.
- No escalation of "Not sure" photos to a stronger model yet.
- UI screens have no automated tests (logic does). Check them by hand on the phone.
- Scan reads one photo at a time; 500 photos may take a minute or two.
