---
status: proposed
---

# 0004. Albums move photos instead of copying them

Farrel chose this on 2026-12-22, on the condition that a test on a real phone goes well. Copying a trip into albums can double its storage, which makes no sense in an app that also cleans up. So a photo moves into its album, with an undo that works, and a photo can be in one group only.

## Considered options

- **Copy (what the app does today).** Safest for the originals, but uses the storage twice.
- **Albums only inside this app.** Uses no storage, but other gallery apps would not show them.

## Check before accepting

- Does Google Photos back up a moved photo a second time, or stop backing it up?
- Do the date taken and the place survive the move?
- Does undo still work after the app was closed?
