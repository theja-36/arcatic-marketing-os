# Google Analytics connection (130), 2026-11-27

**Status: Externally blocked (B). No request was sent to Google, so nothing here shows it works against a real property.**

## What was built

- Settings → Channels → Analytics sources → Google Analytics: property ID and a service account key file. The key is checked with the property before saving, stored encrypted, and never returned.
- Sync (with the other website sources): sessions, users, engaged sessions, key events, revenue and page views per day, plus visits per campaign name matched to campaigns here. Bounces are sessions less engaged sessions.
- Sign-in and data go only to `oauth2.googleapis.com` and `analyticsdata.googleapis.com`; the address inside the pasted key file is ignored.
- Migration `0034` (allows the new source and secret type), applied to the local test stack only.

Names of the API fields and the sign-in were checked against Google's published reference on 2026-11-27 (some from page summaries, not quoted text).

## Checked

| Check | Result |
|---|---|
| Tests with stand-in Google responses | The signed sign-in (verified with the public key), the report requests, refusal messages, key validation, storage encrypted, sync rows and campaign matching, error shown on the source |
| Migrations | All 34 apply to an empty database; row-level security and grant checks pass (plain Postgres image, vector type replaced) |
| Screen, local stack | The form shows; a file that isn't a service account key is refused with a plain message; a `G-` measurement ID is refused by the field |

## Faults found and fixed

- A failing Matomo, Google Ads or Meta source never showed "error" in Settings: the reason was only in "Recent syncs".

## Limits

- Not connected to a real property: field names, permissions and quotas are unproven.
- Days follow the property's time zone.
- Matomo and Google Analytics on the same site would count visits twice; the Analytics screen says so when more than one website source has figures.
- Revenue is stored in the property's own currency.
