# Size-based onboarding wizard, driven in the browser — 2026-12-04

Local test stack (`arcatic-verify` Supabase, API, worker, Temporal test server, web on :3000), signed in as the local demo owner. Two throwaway brands, removed afterwards; the trial plan's brand limit was raised to 3 for the run and put back to 1. No model, no credits, no outside service (the competitor address was `example.com` and was not analysed).

| Path | What was done on screen | Result |
|---|---|---|
| Solo ("Just me") | Business, size, goals, offers, voice, today: **6 steps**, no locations or customer groups | Pass |
| Resume | Page reloaded after step 2 | Came back at "Step 3 of 6" with earlier answers kept |
| Finish (solo) | "Create Brand Kit" | v1 draft: one-liner, business type, location, size, budget, goals, channels, maturity, challenges, offers with price, one audience, differentiator, competitor, tone, banned word |
| Competitor with an address | `[CHECK] Station Tea House \| https://example.com` | One row on the SEO page, status "new", not analysed |
| Approve | "Approve v1" | v1 active; the brand took the business name given in step 1 |
| Medium | Size "Medium" chosen in step 2 | The wizard grew to **7 steps** at once (Places added) with a team-size question and customer groups |
| Finish (medium) | Team 45, one customer group, one branch with hours and area | Draft: size note "…, 45 people", two audiences (the group with its needs and hesitations), service area from the branch, offer with price |

Seen, not faults:
- "What has worked" and "who does the marketing" are kept in the saved answers but not copied into the kit; docs/42 does not say they are.
- The team size is written into the size note, not a separate `profile.team` field as docs/42 suggests.
- A branch's opening hours stay in the answers only.
- Locations are not required for a medium business (already corrected in docs/42).
