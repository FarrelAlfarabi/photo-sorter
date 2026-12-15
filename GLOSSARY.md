# Glossary

- **Trip**: a run of photos with no gap over 48 hours and no jump over 100 km between them.
- **Burst**: photos that look almost the same (hash distance 6 bits or less). One is the best shot.
- **Best shot**: the sharpest photo in a burst.
- **Cut**: a photo the app suggests removing: blurry, screenshot, or duplicate. Always a suggestion, never automatic.
- **Hash (dHash)**: a 64-bit fingerprint of a picture's shape. Similar pictures have similar fingerprints.
- **Sharpness**: Laplacian variance of a small grayscale copy. Low means blurry.
- **Wrong-cut rate**: share of good photos wrongly suggested for removal. The hard test gate.
- **Catch rate**: share of real junk the app found.
- **Description**: one-line AI summary plus tags for one 512px preview (Gemini now, swappable). Saved on the phone; paid for once.
- **Request**: what the user types to sort a trip, e.g. "food, views, selfies".
- **Allowance**: AI photos a user may still describe: 100 free a month plus trip pack photos.
- **Trip pack**: $2.99 purchase, 2,000 photos, no ads.
- **Not sure**: group for photos the sort could not place or that have no description.
- **Demo mode**: no server set up; fake labels, nothing uploaded.
