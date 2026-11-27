# Video as a reference for drafting (57), 2026-11-27

Local real stack (`arcatic-verify`: database, API, worker, Temporal test server, web development server), built-in browser. No model call and no paid call (`ai_request_log` stayed empty). For one check the worker was pointed at a local stand-in that records the request and answers with an error, so no text was produced or saved. The throwaway `[CHECK]` campaign was removed.

| Driven | Result |
|---|---|
| Campaign → Brief & settings: pick a video, then three images, save | Videos listed; a second video locked; four files at most; "Saved"; database held the video and the image |
| Create → Caption: pick a video, Generate | The worker read the stored video and sent three different JPEG frames, with a note that they are frames and the sound is not heard |
| Same job, refused by the stand-in | Failed with the service's reason; no draft saved; no new credit hold |
| Pick a video under Caption, switch to Social post, Generate | Fault found: the hidden choice was still sent. Fixed; the same steps then sent no file |

Tests: a real FFmpeg on a generated clip; another brand's file refused; one video accepted, two or one over 100 MB refused. The full test suite passed, workflow tests included.

## Status

Externally blocked (B): the model set up here does not read pictures, so no AI has seen a frame.

## Limits

- The video's sound is not used. To draft from what is said, add the video as a knowledge source (needs a transcription service).
- Three frames can miss most of a long video.
- A video near the 100 MB limit was not tried; the test clips are small.
