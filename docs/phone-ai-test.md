# Phone AI: scores and speed test

## Speed test
1. Unplug the phone, open the app, tap **Speed test**.
2. Keep 100 photos and tap **Sort on this phone**.
3. Tap **Share these numbers**. The text has times and counts only, no photo names.

## Scores
Goal: at least 95% of placed photos right and 85% of matching photos found, on a messy camera roll.

The test copies a real camera roll: about 240 public photos plus 250 pictures that are not photos (chats, app screens, receipts, papers, QR codes, memes). One half was used to choose the model and the settings, the other half to score them. Private photos were only scored, never used to choose. Every number adds up three typed requests.

| | Placed photos that were right | Matching photos found |
|---|---|---|
| Test half, version 1.2.0 | 46% (128 of 275) | 96% |
| Test half, now | 95% (123 of 129) | 96% (80 of 83) |
| 100 private photos, now | 95% (86 of 91) | 97% (58 of 60) |
| 107 older public photos, four requests, now | 94% (142 of 151) | 92% (96 of 104) |

How sure this is:
- The test half was looked at several times while choosing between models, so expect a little less on new photos.
- 1.2.0 leaves out most screenshots before sorting. The 46% is the model alone, without that step.
- Android shrinks photos a little rougher than the test did. With an even rougher shrink the private photos score 94% right and 95% found.

What each step did on the test half:
- **SigLIP base in place of TinyCLIP** (211 MB, was 25 MB). With all the steps below, TinyCLIP reaches 84% right and SigLIP 95%. SigLIP 2 (93%, or worse when made small) and CLIP B/16 were tried and lost.
- **Not a photo check**: one small sum on what the model already saw. Caught 131 of 133 screens and papers, and wrongly left out 2 of 252 photos.
- **Selfie rivals**: a selfie must not look clearly more like a portrait or a family photo. 18 of 20 placed selfies were right.
- **Near copies**: the same shot, or almost the same within 10 minutes, shows once. The one that fits its group best stays.
- **Neighbours in time**: on the private photos 3 more right, none wrong. Too few to prove much.
- **People check** (YOLOX-Nano): 28 of 28 found on new photos, 2 false alarms (a whale and a statue).

## Known limits
- Indonesian works for about 140 common words. Others are passed on as typed and will mostly fail.
- "Screenshots" as a group attracts odd photos. The clean up handles screenshots.

- Speed is not measured on a real phone yet. On one computer the new model takes about 9 times as long per photo as the old one (204 against 23 ms).
- A photo of a poster or a QR stand may count as "not a photo".

## Build
`modules/phone-ai/tools/get-models.sh` once, to get the model (211 MB). `npx expo prebuild -p android`, then `cd android && ./gradlew :app:assembleRelease`. No account is needed. Code shrinking is off since it broke an earlier build that had the ads library; retest before turning it on.
