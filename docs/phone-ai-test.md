# Phone AI test

Goal: find out whether a small model inside the app is fast enough on a real Android phone. Nothing is uploaded. The Gemini and server code is untouched.

## Try it
1. Install the test APK and open it.
2. Unplug the phone, then tap **Phone AI test**.
3. Keep "100" photos, type groups in English, tap **Sort on this phone**.
4. Tap **Share these numbers**. The text has times and counts only, no photo names.

## How it works
- `modules/phone-ai`: opens a photo, shrinks it to a 224 pixel square, runs the model, returns 512 numbers.
- `src/phoneAi/tokenizer.ts`: turns typed words into the numbers the model reads.
- `src/phoneAi/match.ts`: picks the closest group. If the group does not clearly beat 60 everyday words, the photo goes to Not sure.
- `src/phoneAi/runSort.ts`: reads each photo once while the app is open and times it.

## Known limits
- English words only.
- "People" against "no people" is weak.
- Words like "screenshots" attract odd photos. The existing screenshot rule is better for that.
- Photo results are kept in memory, so closing the app reads the photos again.

## Code shrinking is off
Expo shrinks release builds by default. That removed a class the ads library needs, and the app crashed on opening (`Failed to create an instance of androidx.work.impl.WorkDatabase`). `app.json` turns shrinking off. Before a store release, turn it on again with a keep rule for `androidx.room.RoomDatabase` and retest.

## Build
`npx eas build -p android --profile preview`, or locally: `npx expo prebuild -p android` then `cd android && ./gradlew :app:assembleRelease`.
