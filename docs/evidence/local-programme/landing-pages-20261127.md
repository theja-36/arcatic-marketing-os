# Campaign landing pages (182), 2026-11-27

Local real stack (`arcatic-verify`, migrations through `0032`), built-in browser at 1280 and 375 px. Not staging, not a real phone, nothing deployed.

**What it is:** an approved landing-page draft can be published from the draft screen (desktop or phone) to `/p/<address>`, served by the API itself. You chose this on 2026-11-27 over installing a page builder (your list names GrapesJS or Mautic; neither is used).

Checked with a throwaway `[CHECK]` draft in the demo brand, then removed:

| Check | Result |
|---|---|
| Publish before approval | Refused (409) |
| Publish after approval | Live; visitor gets 200 without signing in, no cookie set |
| Headers | Content-security-policy blocks scripts, forms and outside resources; `noindex` unless chosen |
| A `<script>` typed into the text | Shown as text; no script element on the page |
| Search description | Not shown in the page body |
| Pictures | The attached picture loads; a picture number that isn't there gives 404 |
| Public page layout | No sideways scroll at either width |
| Edit after publishing | Visitors keep the published words; the card says so and "Update page" is unavailable |
| Approve again, update | Same address, new words |
| Take down, publish again | 404 "This page isn't available" for page and picture; then live at the same address |
| Archive, then bring back | 404; stays taken down until someone publishes again |
| Phone editor | The same card; published from there |

Found and fixed while checking:

- Bringing an archived draft back put its page online again by itself. Archiving now takes the page down (in the database, so any route that archives does it).
- A tall picture filled more than a whole desktop screen; pictures are now at most three quarters of the screen height.
- Pictures could stay in a browser's cache for five minutes although the screen said one minute; both are one minute now.

Limits:

- No visual builder, form, sign-up capture, visitor figures or customer's own domain. Videos are not shown.
- The address is on the API's host. A hosted install needs the API publicly reachable and `NEXT_PUBLIC_API_URL` set to it.
- Archiving a **brand** hides its pages; making the brand active again shows them again.
- A page keeps the brand name and colour it had when it was published; a later change appears after "Update page".
- The database rules (who can read or write the table) were tested on a throwaway database, not on a hosted one.
- The audit log records publishing and taking down from the card. A takedown caused by archiving is not in it (archiving a draft isn't logged).
- No way for a visitor to report a page, and no scanning of what is published.
