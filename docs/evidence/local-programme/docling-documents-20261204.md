# PDF and Word documents with a local Docling — 2026-12-04

With your approval, `quay.io/docling-project/docling-serve-cpu` (1.9 GB download) ran in Docker on this Mac only, with a 4 GB memory cap; container, volume and image were removed afterwards. The worker reached it at its default `http://localhost:5001`. The demo brand on the local test stack; the web app in the browser for uploads; the free text model (`baidu/ernie-5.5-flash-preview:free`) for 56 and 161. Two made-up `[CHECK]` files, deleted afterwards with everything made from them.

## A fault real use found, fixed

The first PDF upload failed with "Document conversion timed out." although Docling had converted it in 8.75 seconds. The app's Docling client asked each status poll to wait up to 10 seconds; this Docling version answers at once, so all 120 polls ran out within about a second. The client now leaves at least a second between polls itself (`packages/integrations/src/docling.ts`; new test "spaces its polls itself when the server answers a poll at once"). After the fix, "read again" on the same source succeeded.

## Results

| IDs | Step | Result |
|---|---|---|
| 30, 31 | `check-wholesale-terms.pdf` added through Knowledge → Add knowledge → Document | After the fix: read by Docling, 1 passage, ready; text exactly as written |
| 30, 31 | `check-brand-story.docx` the same way | Read by Docling on the first try, every paragraph kept, ready |
| 56 | A post on "Wholesale for cafes" with the PDF chosen as its reference | Used the PDF's facts (5 kg bags, ships Wednesdays, 10 kg first-order minimum), recorded the PDF as its source, passed the brand check |
| 161 | Repurpose the Word document into an Instagram and a LinkedIn post | Both written from its facts (founded 2014, roast date and farm on every bag, 16-hour cold brew), brand check passed |

6 model requests in all (two of them were asked again after a long answer). No paid call.

Not covered: PowerPoint, Excel and HTML files, scanned PDFs (text recognition), large documents, and a hosted Docling.
