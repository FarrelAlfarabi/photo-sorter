# Phone AI: scores and speed test

## Speed test
1. Unplug the phone, open the app, tap **Speed test**.
2. Keep 100 photos and tap **Sort on this phone**.
3. Tap **Share these numbers**. The text has times and counts only, no photo names.

## Scores
Tuned on 166 public photos. Then checked once on 107 other public photos and 100 private photos. Every number adds up four typed requests.

| | Placed photos that were right | Matching photos found |
|---|---|---|
| Public photos, one word per group | 84% (146 of 173) | 90% (94 of 104) |
| Public photos, now | 96% (127 of 132) | 88% (91 of 104) |
| Private photos, one word per group | 86% (143 of 166) | 96% (90 of 94) |
| Private photos, now | 90% (123 of 136) | 88% (83 of 94) |

One of the four requests (night, nature) was added for this round, so these are lower than scores reported earlier.

What each idea did:
- **Better descriptions**: helped for city, nature, night, museums, animals and hotel rooms. Dropped for food, beach, mountains, flowers, temples and selfies, where the single word was as good or better.
- **Stricter Not sure**: fewer wrong photos, some more left out. That trade is on purpose.
- **Neighbours in time**: private photos went from 123 of 136 right to 130 of 143, with no new mistakes. That is only 3 different photos. The public photos have no times, so this is a weak test.
- **People check**: found 29 of 30 people photos in the tuning set with no false alarm, and 28 of 28 in the new set with 2 false alarms (a whale and a statue).
- **Learning from moves**: small. New public photos found went from 86% to 89%, private photos did not change. A moved photo itself always stays moved.

## Known limits
- Indonesian works for about 140 common words. Others are passed on as typed and will mostly fail.
- "Screenshots" as a group attracts odd photos. The clean up handles screenshots.

## Build
`npx expo prebuild -p android`, then `cd android && ./gradlew :app:assembleRelease`. No account is needed. Code shrinking is off since it broke an earlier build that had the ads library; retest before turning it on.
