# WordPress publishing against a local WordPress — 2026-12-04

With your approval, `wordpress:6-apache` and `mariadb:11` (364 MB download) ran in Docker on this Mac only, as a throwaway site "[CHECK] Tea test site" with a throwaway admin and an Application Password (generated, never printed, deleted afterwards). Containers, network and their two volumes were removed afterwards; the images are kept.

**How the app reached it.** The app refuses `localhost`, private addresses and plain HTTP by design, and that was not weakened. For this run only, the API and worker were started with a test-only preload (`node --import`, kept outside the repository) that made one made-up name, `wp.check.test`, resolve to a public stand-in address (so the app's own address check ran and passed as for a public site) and sent that name's requests to the container. A check in the same process showed `https://localhost` still refused. The worker ran with `PUBLISH_MODE=live` for this run; no other account was connected or waiting.

| Step | Result |
|---|---|
| Connect: `POST /connected-accounts/wordpress` with the site, user and Application Password, for the demo brand | Account active, "wp.check.test (checkadmin)"; the password stored encrypted; categories read ("Uncategorized") |
| A hand-written blog post (title, paragraphs, a heading, a list, the brand's required disclaimer), submitted and approved | The checklist first refused it for the missing disclaimer, as it should |
| Publish now to the WordPress account | The worker published it: WordPress post 4, status publish, `https://wp.check.test/check-cold-brew-in-three-steps/`; paragraphs, heading and list arrived as HTML; the schedule, its publishing job and the content item became "published" with that address |
| A second post with one image from the library | Published as post 6; the image was uploaded (640×640) and set as its featured image |
| Disconnect | Account disconnected and its stored password deleted |

Not covered: a real hosted WordPress (real DNS and HTTPS certificate), categories and tags chosen per post, scheduled (not immediate) publishing to WordPress, and the Postiz channels.

Clean-up note: removing the test posts deleted every `[CHECK]` item in the demo brand of the test stack, 20 in all, including 18 throwaway items left by earlier checks (with 13 of their schedules and one publishing job). No real or demo data was affected.
