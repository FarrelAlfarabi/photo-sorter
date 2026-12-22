# Design note: Photo Sorter

Edge: one tap turns a messy camera roll into clean trip albums. Then sort any trip by a plain request. Free, and everything runs on the phone.

## Flow
1. **Choose.** From and To dates (date taken, both days in full, phone's time zone), albums, or photos picked by hand. No limit. The app shows the count and a rough time first, and a scan can be stopped. `src/app/choosePhotos.ts` is the only place that decides, and no picture outside the choice is opened, sorted or suggested for removal. A photo with no date taken (most WhatsApp photos) uses the day in its name, else the file date, and the app says so.
2. **Scan.** Time, GPS, fingerprint (dHash), sharpness and crispness for each. Copies in albums the app made are skipped.
3. **Trips and junk.** A trip is at least 6 hours and 5 camera photos, more than 50 km from the usual area. The usual area is worked out on the phone from the scanned photos, plus the date and place (never the picture) of one photo from up to 120 other days. It is never saved: at least 14 days in one area that the user left and came back to, or 60 days without leaving. When it is not known, nothing is called a trip. Screenshots and saved pictures never count. Everything else is listed by month. No place saved means no guess. The user can say "This is not a trip". Junk: screenshots, blurry, duplicates (sharpest of a burst kept). The blur check shrinks in halving steps, because one big Android shrink hides smears.
4. **Review.** Every suggestion is shown and ticked. The user can untick any of them, and the app remembers that. Only ticked photos are removed, and Android asks once more. Removed means moved to the phone's trash, which Android keeps for about 30 days. Phones before Android 11 have no trash, so the app offers no removal there.
5. **Sort a trip by request.** Ready made groups or typed words, English or common Indonesian.
   - "By day" uses the time only.
   - SigLIP compares each photo with each group. A group must clearly beat 60 everyday words, or the photo goes to Not sure.
   - Pictures of screens and papers go in no group, also when the clean up did not see they were screenshots.
   - Of near identical photos only the best fit is shown. The result says how many were left out.
   - YOLOX-Nano decides if there are people in the photo. It only runs when the request asks for people.
   - An unclear photo can take the group of the photos taken within 5 minutes and 200 m, if most agree and it nearly fits.
   - Junk goes in no group. The result says how many photos were left out.
6. **Fix mistakes.** Tap a photo, pick the right group. That photo stays there next time, and photos that look much like it are pulled the same way. Saved on the phone, can be reset on the home screen.
7. **Albums.** One album per group, photos copied (never moved). Undo removes the albums the app made.

## Long jobs
Scanning, sorting, making albums and the speed test run inside `runJob` (`src/app/job.ts`). It shows an Android notification with progress, and that also lets the work go on while the user is in another app (`WorkService.kt`). A pop up tells when it is done, unless the user is looking at the app. On Android 16 the progress can also show as a small chip at the top of the screen.

The last scan is saved on the phone (`src/app/savedScan.ts`), so it is still there when Android closed the app. Deleted photos drop out. Date and place of photos the user did not choose are never saved; they are read again.

## Privacy
The app has no internet permission, so Android itself blocks any upload. No accounts, server, ads or tracking.

## Code map
- `src/core/`: pure rules (trips, analysis, cleanup, review, groups, albums). Fully tested.
- `src/phoneAi/`: request reading, translation, matching, people, neighbours, learning, speed report. Fully tested.
- `src/app/`: the sort-a-trip flow. Tested.
- `src/device/`: phone access (library, albums, storage, model). Thin, needs a real device.
- `src/ui/`: screens. Thin; logic lives above.
- `modules/phone-ai/`: Android module that runs the models.

## Known gaps
- Speed and battery of the 1.3.0 model on a real phone are unknown.
- What the AI saw is kept in memory. Closing the app means reading the photos again for the next sort. The scan itself is saved.
- UI screens have no automated tests.
