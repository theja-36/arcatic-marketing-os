# Social posts as reference material (34-35), 2026-11-27

Local real stack (`arcatic-verify`: database, API, worker, Temporal test server, web development server), built-in browser, throwaway `[CHECK]` data. No model call and no paid call (the worker ran with model calls off). The publishing service (Postiz) was a **local stand-in**: no real Postiz and no social platform was contacted.

The audit had both IDs as "Not built". Pasting a post already worked; importing from an account did not exist.

## Pasted post (35)

| Driven | Result |
|---|---|
| Knowledge → Add → Social post | "Added. About 0.05 credits"; ready, 1 passage |
| Search for a word in it | Found; the item shows its link |
| List and item | Now show the platform: "Social post · Instagram" |

## Import from a connected account (34)

| Driven | Result |
|---|---|
| Settings → Channels: connect the stand-in with a made-up key | 1 account found |
| Add → Social post → "past posts of [CHECK] Annapurna", 90 days | Ready; the 2 published posts kept with date and link, markup removed; the queued post and another account's post left out |
| Credits | 0.525 held, 0.05 charged |
| "Import again" with the same posts | Fetched again; 0 charged |
| Disconnect the account, then "Import again" | Failed: "Reconnect [CHECK] Annapurna in Settings → Channels first."; the hold released |
| Delete the item | Gone from the list |

Tests: the text builder, the refusals (missing, another brand's, disconnected, switched off or non-publishing-service account), the reservation, the period asked for, and the workflow (index after import; nothing charged when unchanged).

## Faults found and fixed

- Disconnecting a channel that the publishing service no longer had showed a raw `DELETE … → 404` and left the account active.
- Settings → Channels had no way to disconnect the publishing service itself.
- A failed re-read said only "It couldn't be read again."; the item now shows why.

## Limits

- Only posts the publishing service lists for the period (up to 365 days) are imported, up to about 20,000 characters, newest first. Whether a real Postiz lists posts made outside it, or keeps a year of them, is not checked.
- "Re-check every …" marks the item as due; nothing re-reads it by itself.
- Use of these posts by a real model in a draft is not yet checked.
