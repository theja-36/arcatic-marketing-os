# Editing existing drafts on a phone (157), 2026-11-27

Local real stack (`arcatic-verify`), built-in browser at 375 x 812. Not a real phone, not staging.

**/m → Create → My drafts** lists a brand's editable items, sent-back ones first. Opening one allows changing words and attachments, saving a new version and sending it for approval.

Checked with a throwaway `[CHECK]` Instagram draft, then removed:

| Check | Result |
|---|---|
| Layout | No sideways scroll; text boxes 16 px (no zoom on focus) |
| Missing disclaimer | Listed on the screen; "Send for approval" unavailable until fixed and saved |
| Unsaved words, then reload | Restored |
| Save | New version; stored copy cleared |
| Send for approval | Status "in review"; warning that a change withdraws it |
| Someone else saves first | Save refused; their version shown; phone words shown separately, still there after a reload, not applied; "Discard them" removes them |
| New version over a pending review | Status back to draft, approval cancelled |
| Picture from the media library | Attached, saved, in the stored version |
| Publish panel | Hidden while anything is unsaved |

**Other channels** (second fresh `[CHECK]` draft, also removed): copy buttons unavailable while anything is unsaved; "Copy for Facebook" made a linked Facebook draft with the same words, which opened with its own checks; the original then listed the copy and no longer offered Facebook. A copy offers the original's channel again (the desktop editor does the same), so a second draft for that channel can be made by mistake.

Looked at without saving: an approved video draft (words only, warning that a change sends it back to draft); a sent-back sample email (reviewer's note shown, two formatted-text fields, nothing marked changed on opening).

Found and fixed while checking: the screen did not say why "Send for approval" was unavailable; after a refused save the kept words could be relabelled as belonging to the newer version, which a later reload would have applied over it.

Not verified: a real phone, camera upload, saving a formatted-text or video draft from the phone, a reviewer role, the note shown when a brand has more than 100 recent items.

Typecheck passes; tests: database 10, integrations 42, web 39, ai 72, core 376, api 275, jobs 121 + 1 skipped; secret scan clean.
