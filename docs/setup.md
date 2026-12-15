# Setup steps only Farrel can do

Everything here needs your accounts. Nothing costs money on the free tiers.

## 1. Wake up the Supabase project
- Project `photo-sorter` (ref `iiwajwhocbetapecydmh`) is paused.
- Supabase free plan allows 2 active projects. `zonein` and `lingkaran-release` are active, so pause one of them first, or use another account.
- Dashboard > project > Restore.

## 2. Turn on anonymous sign-in
- Dashboard > Authentication > Sign In / Providers > allow anonymous sign-ins.
- Each phone install gets its own hidden user, so the 100 free photos are counted per install.
- Later: turn on CAPTCHA for sign-ups to slow down abuse.

## 3. Put the database and functions on the server
```
npx supabase login
npx supabase link --project-ref iiwajwhocbetapecydmh
npx supabase db push                          # creates ai_usage, sort_counts, purchases
npx supabase functions deploy describe sort usage
npx supabase functions delete label           # old function, replaced by describe
```

## 4. Add the Gemini key (server only)
- Get a free key at Google AI Studio (aistudio.google.com/apikey).
- Dashboard > Edge Functions > Secrets > add `GEMINI_API_KEY`.
- To test without a key first, add `MODEL_PROVIDER` = `fake` instead.
- The old key was pasted in chat once. Make a new one and delete the old one.

## 5. Point the app at the server
- Copy `.env.example` to `.env`.
- Fill `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from Dashboard > Project Settings > API Keys (the publishable one, never the secret one).

## 6. Build and install
```
npx eas login
npx eas build -p android --profile preview
```
Install the APK from the link on your phone.

## 7. Before a public release
- AdMob account: create an app and a banner unit, put the id in `EXPO_PUBLIC_ADMOB_BANNER_ID`, and replace Google's test app id in `app.json` (`androidAppId`).
- Google Play Console ($25 one-time): data safety form (photos sent to Google Gemini when AI sorting is on; ads SDK collects device id), ads declaration, content rating.
- Trip pack product (`trip_pack`, $2.99) in Play Console, then billing in the app (not built yet, see design.md).
- Privacy policy page (required by Play for photo access and ads).
- Switch off the free Gemini tier for real users: free tier inputs may be used by Google. Use the paid tier or swap the model (see ADR 0002).
