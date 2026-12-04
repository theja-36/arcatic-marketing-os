# Website analytics (Matomo) and email (Mautic) against local servers — 2026-12-04

With your approval, `matomo:5-apache`, `mautic/mautic:5-apache` and `mariadb:11` ran in Docker on this Mac only, each with throwaway admins, passwords and an access token (generated, never printed, deleted afterwards). Containers, networks, volumes and these three images were removed afterwards. Mail from Mautic went to the test stack's local mail catcher; nothing left this Mac.

**How the app reached them.** As for WordPress: the app's address rules (no `localhost`, private addresses or plain HTTP) were not changed. For this run the API and worker were started with a test-only preload, kept outside the repository, that mapped two made-up names (`matomo.check.test`, `mautic.check.test`) to the containers. The Mautic container was told its requests were HTTPS, as it would be behind a real certificate. The worker ran with `PUBLISH_MODE=live`; no other account was connected or waiting.

## 123 Website analytics (Matomo)

| Step | Result |
|---|---|
| Matomo installed with one site; 6 visitors × 3 pages recorded through Matomo's own tracking endpoint, 3 of them from a `check-monsoon` UTM campaign; Matomo's archiving run | Matomo: 6 visits, 6 visitors, 18 actions |
| Settings → Channels → Matomo: `PUT /analytics/connections/matomo` (site 1, token, demo brand) | Checked against Matomo, saved encrypted, active |
| Analytics sync | One `site` row (6 visits, 6 visitors, 18 actions) and one `utm` row for `check-monsoon` (3 visits) |
| Analytics screen, in the browser | "Website visits 6, new this period" (not marked sample), the visits-per-day chart and trend |

## 120 Email distribution and 124 Email performance (Mautic)

| Step | Result |
|---|---|
| Mautic installed; API with basic sign-in on; one segment "[CHECK] Tea newsletter" with two made-up contacts | — |
| Settings → Channels → Mautic: `PUT /publishing/connections/mautic` | Signed in; the segment became a sending target |
| Two hand-written emails (subject, preheader, text with the brand's required line, a call to action), approved and sent now to the segment | Both delivered to both contacts in the local mail catcher; schedules and jobs "published"; Mautic recorded email 1 and 2 |
| One email opened in each send (its tracking image loaded); the link in the second clicked | The click went through Mautic to the link with the app's UTM tags added. Mautic ignores clicks that look like bots: the first test click (plain `curl`) was not counted, a browser-like one was |
| Analytics sync | Per email: 2 sent, 1 opened; the second: 1 click |
| Analytics screen, in the browser | "Email open rate 50%, 4 delivered", "Email click rate 25%"; breakdown row "2 emails: 4 delivered, 50% opened, 25% clicked" |

Seen, not fixed here:
- A call to action becomes a link only when its text carries one (`[See the roast calendar](https://…)`); otherwise it is sent as bold text. This is how the email builder works, not a fault.
- The "What each channel can report" table shows Email (Mautic) link clicks as "Not provided" while the same page shows the click rate: that table reads only social-post rows. The Analytics page and route belong to the other session's unfinished changes, so it was left as it is.
- A failed sync of the disconnected Postiz sample connection is listed three times under the breakdown.

Not covered: a hosted Matomo or Mautic (real DNS and certificates), Mautic sending through a real mail service, bounces and unsubscribes, Matomo goals or conversions, and more than one day of data.
