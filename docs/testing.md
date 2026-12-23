# Testing plan

Source: the Trip Cleanup Edge and Test Plan page (https://claude.ai/artifact/3ioER5xLG6HuvMymB4H32C). Cost: zero.

## Automated (TDD, run on every change)
`npm test` runs all unit tests. Rule: write the failing test first, then the code.
- choice: days, calendar, count and rough time, which photos are read
- moments: busy periods from dates only, heavy and light photographers, names and hidden periods, place and time zone as an extra clue
- analysis: fingerprint, sharpness, shrinking
- screenshots, cleanup plan (never cuts the best shot of a burst; one cut per photo)
- score: wrong-cut rate and catch rate against the gates below
- offline: no internet permission, no server or ad library, no code that calls a server
- phoneAi: request reading, translation, matching, people, neighbours, learning, speed report
- app: long jobs and their notification, the saved scan, groups, albums, review, sort flow, removed photos go to the trash and are never deleted for good, undo touches only copies the app made, a photo number that now belongs to another photo

## On a simulated Android 16
Trash, albums and undo use Android itself, so tests with vitest cannot prove them. For each: do it in the app, then read Android's list with `adb shell content query --uri content://media/external/images/media`. Check the number of photos, the album folder and the date taken of the copies.

## Manual, on a real Android phone
1. Build a labelled set of about 300 consented photos (keep or cut, trip, day, best of burst).
2. Run the app, export which ids it flagged, and score with `scoreCleanup` in `src/core/score.ts`.
3. Tune `blurThreshold`, `crispThreshold`, `maxHashDistance` and `maxBurstDistance` in `src/core/cleanup.ts`.
4. Sort test: 3 requests ("food, views, selfies", "by day", "people, places") on one trip. Compare with your own sort.
5. Five-friend script from the test plan page.

## Gates
| Measure | Continue | Stop |
|---|---|---|
| Wrong-cut rate | 2% or less | over 5% |
| Catch rate | 70% or more | under 50% |
| Best-pick hit rate | 70% or more | under 55% |

## Data rules
Only consented photos. Delete the set after testing. Private photos stay out of this public repo.
