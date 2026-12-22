# Glossary

- **Trip**: a run of photos with no gap over 48 hours and no jump over 100 km between them.
- **Burst**: photos of the same shot: copies (hash distance 3 bits or less), or taken within 10 seconds of each other and 12 bits or less. One is the best shot.
- **Best shot**: the sharpest photo in a burst.
- **Cut**: a photo the app suggests removing: blurry, screenshot, or duplicate. Always a suggestion, never automatic.
- **Hash (dHash)**: a 64-bit fingerprint of a picture's shape. Similar pictures have similar fingerprints.
- **Sharpness**: Laplacian variance of a small grayscale copy. Very low means there is almost nothing to see. Also picks the best shot.
- **Crispness**: how much fine detail a photo loses when it is blurred again, 0 to 1. Low means smeared or out of focus.
- **Left out**: photos the clean up suggests removing. They go in no group and no album, and the result screen says how many.
- **Wrong-cut rate**: share of good photos wrongly suggested for removal. The hard test gate.
- **Catch rate**: share of real junk the app found.
- **Description**: one-line AI summary plus tags for one 512px preview (Gemini now, swappable). Saved on the phone; paid for once.
- **Request**: what the user types to sort a trip, e.g. "food, views, selfies".
- **Allowance**: AI photos a user may still describe: 100 free a month plus trip pack photos.
- **Trip pack**: $2.99 purchase, 2,000 photos, no ads.
- **Not sure**: group for photos the sort could not place or that have no description.
- **Demo mode**: no server set up; fake labels, nothing uploaded.
- **Phone model**: the small picture model shipped inside the app (TinyCLIP). Runs on the phone, uploads nothing.
- **Everyday words**: 60 common things a photo can show. A group must clearly beat them, or the photo goes to Not sure.
