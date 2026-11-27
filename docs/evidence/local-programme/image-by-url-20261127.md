# Image by URL (43), 2026-11-27

Local real stack (`arcatic-verify`: database, storage, API, web development server), built-in browser. Importing one public image was approved by the owner on 2026-11-27.

Image: `https://www.gstatic.com/webp/gallery/1.jpg` (Google's public WebP sample gallery).

| Driven | Result |
|---|---|
| Media library → paste the address → Import | "Image imported."; marked "from URL"; 44,891 bytes, 550×368, JPEG; thumbnail shows the picture |
| Import `https://127.0.0.1/x.jpg` | Refused: "URL resolves to a private or reserved address." |
| Open the image → Delete | "Deleted."; the database row and the stored file are both gone |

Already covered by tests with fakes: redirects re-checked at every step, SVG and non-images refused by content, the size limit.

## Limits

- One JPEG from one host. PNG, GIF, WebP and redirecting addresses were not tried against real hosts.
- Hosts that refuse unknown automated clients will refuse the import.
