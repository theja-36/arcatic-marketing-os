# The 16 built, unverified features (43, 72, 121, 125-129, 131-132, 134-135, 144, 168-169, 171), 2026-11-27

Local real stack (`arcatic-verify`: database, API, worker, Temporal test server, web development server), built-in browser and the real API. The worker ran with no model key and a daily limit of 0: no model call and no paid call (`ai_request_log` stayed empty). Nothing was sent or published. Throwaway `[CHECK]` data and test accounts were removed.

## Now verified (V): 168, 169, 171

| ID | Driven | Result |
|---|---|---|
| 168 | Members page on the trial plan; accepting an invitation as a new local user through the API | Inviting past the limit was refused. The app did not apply the limit when an invitation was accepted: after migration `0033`, a full plan refused and a free seat accepted |
| 169 | Three made-up connected accounts; turning on a fourth | Refused with the plan's limit; turning one off and on worked |
| 171 | Quotes on the create screen; reservations left by earlier real-model runs | Costs match the cost table (blog 8; economy 4, premium 24); 1.5 times is held |

## Still unverified (U): 13

| ID | Driven | What is left |
|---|---|---|
| 43 | Media page against an in-memory picture host: private, local, `file:`, redirect to private, non-image, SVG, missing, over 20 MB, unknown name and dropped connection all refused with a reason; one PNG imported, listed as "from URL", shown, then deleted | One import from a real public address |
| 72 | Manual: nothing generated. Immediate: one job started. Paused: nothing. Resumed: the next job. Holds released, credits unchanged | One scheduled generation completing with a real model |
| 121, 125-129, 131-132 | Totals and breakdowns for 7 days, 30 days and a year matched hand counts (after fixes); a planted posting-time pattern was found; accept and dismiss worked | Figures a platform supplied. Only hand-entered test rows were used, which you decided do not count |
| 134-135 | Five edits of stand-in drafts, approved; proposals shown; accepted guidance listed; a Brand Kit change approved as a new version | Guidance reaching a real generation |
| 144 | Not run | Re-run a brief with a real model; today's model calls were switched off |

## Found and fixed

- Accepting an invitation ignored the plan's seat limit (migration `0033`, smoke test added).
- A failed campaign topic showed "Child Workflow execution failed" instead of the reason.
- The classic create screen said "≈ 1 credits".
- Website, ad and follower figures left out today.
- Email breakdown rows showed zeros; unreported clicks showed "0"; follower figures were never shown; "Nothing to measure yet" sat above figures.
- Posting-time recommendations used India time for every brand.
- "Recalculate" did nothing after its first press in an hour.
- An address that could not be found or reached showed "Something went wrong."

## Observed, left as is

- A channel card says "Not connected" above figures collected earlier (deliberate and tested).
- Channel and campaign rows do not open anything; a recommendation's evidence shows internal ids.
- Posting-time recommendations are not passed into generation.
- Words proposed for banning after edits include ordinary ones ("every", "single", "cup").
- Pending invitations do not reserve a seat.

## Limits

- 168: migration `0033` is applied to the test stack only. No invitation email was delivered.
- 169: connecting an account through the publishing service was not run.
- 171: premium and economy were quoted, never charged with a real model.
- 134-135: the "AI" drafts were written by hand and marked as stand-ins; no model wrote them.
