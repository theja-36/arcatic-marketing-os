# Five unverified areas driven on screen (2026-11-27)

Local test stack (`arcatic-verify`, migrations through 0032), real API, worker and FFmpeg, demo owner in the browser. No AI model call, no paid service. All test data was removed afterwards and the test workspace was put back on its trial plan.

## Questionnaire to approved Brand Kit (1-3, 184)

* Filled all five steps; a reload resumed at the step reached, with the answers; Back and Continue kept them.
* "Create Brand Kit" made a draft holding the facts, offers, audience, competitor, banned word and both languages.
* Website reader: **the site was made up and served to the API from memory** by a throwaway start script, so no real website was read. It listed contact details, description, a channel and a colour from two pages. Two ticked items were added, saved and approved.
* Running the questionnaire a second time kept what had been added from the site.

## Media library (39)

New folder, upload into it, name, description and tags saved, search by name and by `#tag`, move several out and one back, rename the folder, replace a file, delete a file, delete the folder (its other file stayed). The browser's "are you sure" and rename boxes were answered by script.

## Campaign timeline (49)

A 14-week campaign with topics on the edges of weeks: the weekly grid, the Topics tab grouped by week, the planner and the month calendar all put each topic on the right day, with Sunday in the week that began the Monday before.

## Audio (93-94)

A 4 s video with its own sound muted and a 6 s tone added at 50 % volume with 1 s fades, rendered through the editor and measured in the preview file (mean level, dB):

| At | 0 s | 0.45 s | 1.5-2.5 s | 3.45 s | 3.85 s |
|---|---|---|---|---|---|
| Faded, 50 % | -51.4 | -36.1 | -30.1 | -36.1 | -51.4 |
| After "Remove audio" | -91.0 | -91.0 | -91.0 | -91.0 | -91.0 |
| Clip unmuted again | -24.5 | -24.1 | -24.1 | -24.1 | -24.1 |

The source tone is -21.1 dB: 50 % is -6 dB and mixing a mono file into stereo takes a further 3 dB. The fade-out lands at the end of the video, although the audio runs longer. Only the free preview was rendered, not a final.

## Several brands (167)

The trial plan allows one brand, so the test workspace was put on the 3-brand plan for this run. Added a third brand on screen; a fourth was refused ("Your plan allows 3 brands."). Switching from the top bar kept the section and showed only that brand's campaigns. Permissions between brands were not re-tested here (see 165-166).

## Found and fixed

1. The business name typed in the questionnaire was used for writing but never shown: the brand kept its old name. Approving a Brand Kit now gives the brand that version's name.
2. After approval the page still said "2 items added. Save the draft, then approve it."
3. After "Replace file", the preview and thumbnail kept a link to the removed old file, so the old picture stayed until the link failed.
4. The campaign's weekly grid stopped at 12 weeks without saying so. It now shows up to 53 and says when it cuts.
5. The grid's hidden screen-reader text widened the whole page by a few pixels.
6. A newly added brand was missing from the brand switcher, which then showed the first brand's name while you were on the new one.

Fix 2 was checked with a stand-in website result inside the page, not saved. The 53-week notice itself was not seen (it needs a campaign longer than a year).

## Limits

* Items added from the website are recorded as added by hand; the kit does not keep which page they came from.
* Not covered: Drive import (42) and image by URL (43).
