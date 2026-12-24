# Design note: Photo Sorter

Edge: tap a busy period, name it, and sort it into albums by your own words. Free, and everything runs on the phone.

## Flow
1. **Moments.** Nothing is read until the user taps "Find my moments" (`src/app/mayRead.ts`). After that the app reads the dates of all photos on opening, until the user turns it off, and shows busy periods as cards (`src/core/moments.ts`). It never says what a period was. The user taps one, corrects the dates and names it. The name goes on the albums.
   - A busy day has at least 20 camera photos and 3 times the usual number. "Usual" is the middle day of the four months around it, quiet days included. Calmer days next to it belong to it, and one quiet day does not end it.
   - Screenshots and photos without a capture time (most WhatsApp photos) do not start a moment, but they are in it by date. That date is often when they arrived.
   - Place and time zone are only an extra clue, from one photo a day for the newest 365 days with photos (`src/core/places.ts`). They add calm periods away from home and a short note on the card. Without them nothing is lost.
   - Saved on the phone: names, dates and hidden periods. Places are never saved.
2. **Or choose.** From and To dates (date taken, both days in full, phone's time zone), albums, or photos picked by hand. No limit. The app shows the count and a rough time first, and a scan can be stopped. `src/app/choosePhotos.ts` is the only place that decides, and no picture outside the choice is opened, sorted or suggested for removal. A photo with no date taken (most WhatsApp photos) uses the day in its name, else the file date, and the app says so.
3. **Scan.** Time, GPS, fingerprint (dHash), sharpness and crispness for each. Copies in albums the app made are skipped. Three photos are opened at once (`src/app/ahead.ts`), and JPEG files at a half or less of their size when that is still big enough (`PhotoReader.kt`).
4. **Junk.** Screenshots, blurry, duplicates (sharpest of a burst kept). The blur check shrinks in halving steps, because one big Android shrink hides smears.
5. **Review.** Every suggestion is shown and ticked. The user can untick any of them, and the app remembers that. Only ticked photos are removed, and Android asks once more. Removed means moved to the phone's trash, which Android keeps for about 30 days. The app needs Android 11 or newer for this.
   - Two photos are duplicates when they look the same (dHash) and a 90 by 80 grey copy matches almost perfectly, or when they were taken within 10 seconds and nothing in them changed. For that the app lines the two grey copies up (small moves, 5% zoom), then looks at each part: one part that differs, like a person who walked in, keeps both. The review shows the photo that stays next to its duplicates.
   - "Find junk" does the same check on the whole gallery. It starts only from the button "Scan all my photos". Nothing is ticked in advance, because 4 of 20 duplicate suggestions were wrong in the last check. The list is saved apart from the last scan, and holds only the suggested photos and the ones that stay.
   - Only photos taken seconds apart, or with nearly the same dHash, are compared. That gives the same answer as comparing every pair. The work is done in short turns so the app does not freeze.
   - Before the question, photos deleted since the scan are dropped. A duplicate stays when the photo to keep is gone.
   - Android's "OK" only means that the user tapped yes. So the app reads the photo list again and says how many are really in the trash.
6. **Sort by request.** Ready made groups or typed words, English or common Indonesian.
   - "By day" uses the time only.
   - SigLIP compares each photo with each group. A group must clearly beat 60 everyday words, or the photo goes to Not sure.
   - Pictures of screens and papers go in no group, also when the clean up did not see they were screenshots.
   - Of near identical photos only the best fit is shown. The result says how many were left out.
   - YOLOX-Nano decides if there are people in the photo. It only runs when the request asks for people.
   - An unclear photo can take the group of the photos taken within 5 minutes and 200 m, if most agree and it nearly fits.
   - The next two photos are opened while the model reads this one.
   - What the models saw is saved on the phone (`src/phoneAi/seen.ts`), so a photo is read once. An edited photo is read again. A photo from the scan of an older app version has no edit time, so it is not saved.
   - Junk goes in no group. The result says how many photos were left out.
7. **Look and fix.** Any group, Not sure or the whole moment opens as a grid (`PhotoViewer.tsx`). Tap a photo to see it large, swipe, zoom, or go full screen. Move one photo from there, or select several in the grid. A moved photo stays there next time, and photos that look much like it are pulled the same way. Saved on the phone, can be reset in More.
8. **Albums.** The user picks which groups become an album, and copy or move. Copy is the default.
   - **Copy.** The copy keeps its date, its place and the file date (`Gallery.kt`), and the app counts the copies in Android's list before it says they are there. Undo moves only the copies the app made to the trash. It never touches the album folder, so photos the user added stay.
   - **Move.** Android asks once if the app may change the photos. The file is renamed into the new folder, not copied, so a stop halfway cannot lose it (`src/app/moveAlbums.ts`). The old folders are written down before the first photo moves. Undo puts each photo back under its old name. Android lets apps put photos only in DCIM and Pictures, so a photo from elsewhere, such as WhatsApp's own folder, is copied instead: it could never go back.
   - Undo works for the albums made last. "Open my gallery" opens the first screen of the gallery app, since no way to open one album works in all of them.
9. **What is saved.** The last scan, choices and the albums made last, on the phone only. Google backup is off. A saved photo must match by number, name and date, because Android can give a number to another photo.

## Screens
- Three tabs: **Sort** (last scan, moments, choose photos), **Clean up** (junk in the whole gallery) and **More** (albums made last, moments on or off, what the app learned, speed test).
- One step per screen, with one main button at the bottom. Sorting has two steps: pick the groups, then check the albums. Copy or move is asked only when the user taps Create.
- Android's back button goes one step back: full screen, photo, grid, result, groups, first tab.
- Photos bring the colour. Green is for what can be tapped, red only for the trash. Shared parts are in `Screen.tsx`, `Button.tsx`, `Icon.tsx` and `theme.ts`: use those before making a new look.
- **Logo.** A crooked photo lands on a neat stack: messy becomes sorted. It is the app icon, the picture while the app opens, the welcome screen and, in a simpler form, the notification. It is not on other screens, because photos bring the colour there. All pictures of it are made by `assets/make-logo.mjs`: change it there, not in the PNG files.

## Long jobs
A scan never starts by itself, only from a button that says so.

Scanning, sorting, making albums and the speed test run inside `runJob` (`src/app/job.ts`). It shows an Android notification with progress, and that also lets the work go on while the user is in another app (`WorkService.kt`). A pop up tells when it is done, unless the user is looking at the app. On Android 16 the progress can also show as a small chip at the top of the screen.

The last scan is saved on the phone (`src/app/savedScan.ts`), so it is still there when Android closed the app. Deleted photos drop out.

## Privacy
The app has no internet permission, so Android itself blocks any upload. No accounts, server, ads or tracking.

## Code map
- `src/core/`: pure rules (moments, places, analysis, cleanup, review, groups, albums). Fully tested.
- `src/phoneAi/`: request reading, translation, matching, people, neighbours, learning, speed report. Fully tested.
- `src/app/`: the sort flow. Tested.
- `src/device/`: phone access (library, albums, storage, model). Thin, needs a real device.
- `src/ui/`: screens. Thin; logic lives above.
- `modules/phone-ai/`: Android module that runs the models.

## Known gaps
- The numbers for a busy day come from made up galleries, not from real ones.
- Someone who takes very many photos every day gets few suggestions. Choosing dates by hand always works.
- Speed and battery of the 1.3.0 model on a real phone are unknown.
- What Google Photos backup does with moved photos was not tested. New folders may need to be turned on in its settings.
- UI screens have no automated tests. They were checked in a browser with a fake phone, and on a simulated Android phone.
