# Review-window reminder — 2026-11-27

ID 65. Local test stack (`arcatic-verify`), real database, throwaway `[CHECK]` campaign with two unwritten posts two days ahead and a 72-hour window. Removed afterwards.

The activity was run directly, not by the 15-minute timer, and with no push or email sender.

| Check | Result |
|---|---|
| First run | 3 reminders, one for each member who can approve |
| Second run | 0: nobody is told twice |
| Wording | "2 posts planned for 29 Nov aren't approved yet. None have been written yet." |
| Bell on screen (built-in browser) | Shows the reminder, linking to the campaign |

Unit tests cover the reader's time zone, the window opening, a passed posting time, paused and deleted-brand campaigns, and who is left out; the workflow test covers the new step.

Not checked: the timer running it, push delivery, a hosted database.

Rules: planned and active campaigns only; a post counts as going out at 10:00 on the reader's clock, the same assumption the campaign screen makes; once per person, campaign and planned day; in-app and push, never email.
