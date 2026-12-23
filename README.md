# Photo Sorter

Free Android app (Expo / React Native). It shows busy periods in your camera roll, like a trip or a wedding. Name one, get clean up suggestions (blurry, screenshots, duplicates), then sort it by a plain request like "food, beach, people" and turn the groups into albums. Everything runs on the phone. The app has no internet permission. See `docs/design.md`.

## Run

```
npm install
npm test
npm run typecheck
modules/phone-ai/tools/get-models.sh   # once, 211 MB
npx expo prebuild -p android && cd android && ./gradlew :app:assembleRelease
```

Expo Go does not work: the app has its own Android module (`modules/phone-ai`).
