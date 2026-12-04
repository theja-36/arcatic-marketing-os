# Document upload: TXT and CSV, driven in the browser — 2026-12-04

Local test stack (`arcatic-verify`), API, worker, Temporal test server, web on :3000; signed in as the local demo owner; the demo brand. Knowledge → Add knowledge → Document. Two made-up `[CHECK]` files were attached through the page's own file field (set by script, as a person choosing a file would), then added. No model; 0.25 credits each (app credits). Both removed afterwards with their stored files.

| File | Result |
|---|---|
| `check-opening-hours.txt` (opening hours and a roastery tour) | Uploaded to storage, read by the plain-text parser, 1 passage, status ready. Search "roastery tour Saturday" found it |
| `check-price-list.csv` (two products with size and price) | Read by the CSV parser: each row became "product: …; size: …; price_rupees: …". Search "Monsoon Masala blend price" found it |

Search ran as keyword match only: no embedding service is configured on this stack, as the screen says.

Not covered: PDF, Word, PowerPoint, Excel and HTML, which go through the Docling service (a download, not approved). So IDs 30 and 31 are partial, not verified.
