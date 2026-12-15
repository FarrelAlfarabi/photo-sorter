# Photo Sorter

Android app (Expo / React Native). Scan your camera roll, get trips, junk suggestions (blurry, screenshots, duplicates), then sort any trip by a plain request like "food, views, selfies" and turn the groups into albums. See `docs/design.md`.

## Run

```
npm install
npm test            # all unit tests (app, server, SQL)
npm run typecheck
npx expo start      # needs a development build on a real Android phone (photo access does not work in Expo Go)
```

Build an installable APK with EAS (free account): `npx eas build -p android --profile preview`.

## Demo mode vs server mode

- No `.env` = demo mode. Everything works, but AI labels are fake and nothing is uploaded.
- With `.env` (copy `.env.example`) the app uses the Supabase server for real AI descriptions.

## Secrets

The Gemini key lives only in Supabase secrets as `GEMINI_API_KEY`. Never in the app, `.env` or git. The app refuses to start if it finds an AI key in its config.

Setup steps only Farrel can do: `docs/setup.md`.
