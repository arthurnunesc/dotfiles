---
name: sort-watch-later
description: Reorganize the user's YouTube Watch Later playlist, grouped by channel, oldest to newest. Use for "organiza meu Watch Later", "Assistir mais tarde", "reorganizar a playlist por canal", or /sort-watch-later.
---

# Organize the Watch Later playlist

## Rule
- Group videos by channel. Inside a channel, oldest to newest by publish date.
- Order the channels by the publish date of their oldest video in the list.
- A collab ("X and Y") goes under X.
- Never remove or play a video. Only change the order.

Calling this skill is the approval to reorder. Do not ask for a plan review. Reply in the user's language.

## Steps
Use Claude in Chrome (the user's signed-in browser). The script is `watch-later.js`, in this skill's folder.

1. Open `https://www.youtube.com/playlist?list=WL` in a tab of this session and wait 4 s. If it is signed out, or not sorted by "Manual", stop and tell the user.
2. Read `watch-later.js` and run its full text with `javascript_tool`.
3. Run `WL.read(); 'started'`, then `await WL.wait(30)` until the status is `read`.
4. Run `WL.plan()`. Check that `videos` equals `header`, and look at `noDate` (those videos sort last). If the counts differ, some videos are probably unavailable: carry on and mention it. Check that collab names were split correctly.
5. Run `WL.backup()` and write the ids to `~/.local/state/sort-watch-later/<YYYY-MM-DD-HHMM>.txt` (create the folder if needed). Never save them in this skill's folder: it may be in a public repository. Check the id count before moving anything.
6. If `moves` is 0, the list is already in order: skip to step 9.
7. Test with `await WL.run(0, 2)`. If it returns `done`, run `WL.run(2); 'started'` and poll with `await WL.wait(35)`, at most 3 per `browser_batch` (5 timed out). If a call times out, the script keeps running in the page: check `WL.progress()` and keep polling, do not start `WL.run` again. Each move takes about 3.5 s.
8. If the status is `stopped: ...`, take a screenshot to see why. Then reload and repeat from step 2: the new plan holds only the remaining moves. Keep the first backup. After two stops at the same point, tell the user.
9. Reload the page, run the script again, then `await WL.verify()`. It must give `orderOk: true` and an empty `missing`. If `added` has videos, the user saved them during the run: repeat from step 3 to place them.
10. Run `WL.cleanup()` and close the tab.

## Limits
- The menu labels are matched in English ("Move to top", "Move to bottom"). If YouTube is in another language, change the text in `move()`.
- `javascript_tool` cuts strings at 1,000 characters and arrays at 100 items. Split longer output.

## Report
Keep it short: number of videos and channels, first and last channel, channels with the most videos, anything unusual (no date, added, missing), and a link to the backup.
