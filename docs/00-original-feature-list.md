| IDs     | Capability                                                                                  | Foundation repos                                             |
| ------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1-5     | Website onboarding, business goals/audience, website analysis, initial identity             | Firecrawl + Langflow (later: Payload + Firecrawl + Langflow) |
| 6-10    | Brand Kit, profile, positioning/name editing, brand-aware generation                        | Supabase + Langflow                                          |
| 11-19   | Voice, purpose, audience, tone, emotions, character, syntax, language, editable traits      | Langflow                                                     |
| 20-25   | Visual description, keywords, logos, colors, fonts, kit updates                             | Supabase + Fabric.js                                         |
| 26      | Regenerate existing drafts after brand changes                                              | LangGraph (later: Temporal)                                  |
| 27-29   | Source library, extra websites, product/service-page knowledge                              | Firecrawl + Langflow                                         |
| 30-31   | Document upload and business-document ingestion                                             | Unstructured (later: Docling)                                |
| 32-33   | Video knowledge ingestion and transcription                                                 | Whisper + FFmpeg                                             |
| 34-35   | Social-account reference sources                                                            | Postiz + custom platform connectors                          |
| 36-37   | Paste text, analyze and save named knowledge                                                | Langflow + Supabase                                          |
| 38      | Google Drive knowledge import                                                               | Langflow + custom Drive connector                            |
| 39-43   | Media library, image/video upload, Drive media import, image URLs                           | Supabase                                                     |
| 44-45   | AI-generated assets and reuse of brand assets                                               | ComfyUI + Supabase                                           |
| 46-49   | Strategy, weekly plans, campaigns, timeline                                                 | Langflow + Supabase                                          |
| 50-54   | Dates, goals, themes, audiences, campaign-specific context                                  | Supabase + Langflow                                          |
| 55-57   | Campaign webpage/document/image/video references                                            | Firecrawl, Unstructured, Whisper                             |
| 58-64   | Topics, topic editing, frequency, content types, volume, channels, defaults                 | Langflow + Supabase                                          |
| 65-69   | Review windows, concurrent campaigns, future planning, timed/immediate generation           | LangGraph + Postiz                                           |
| 70      | Generation credit preview                                                                   | Lago + custom estimator                                      |
| 71-72   | Regenerate campaign and turn generation on/off                                              | LangGraph + Supabase                                         |
| 73-74   | Social posts and captions                                                                   | Postiz + Langflow                                            |
| 75      | Static visual posts                                                                         | Fabric.js + ComfyUI                                          |
| 76-77   | Emails and blogs                                                                            | Langflow + GrapesJS                                          |
| 78-79   | AI images and videos                                                                        | ComfyUI                                                      |
| 80      | Multilingual generation                                                                     | Langflow                                                     |
| 81-82   | Review and manual personalization                                                           | Postiz + custom editor                                       |
| 83-86   | Improve, change tone, simplify, avoid words                                                 | Langflow                                                     |
| 87-89   | Regeneration, bulk edits and regeneration focus                                             | LangGraph                                                    |
| 90      | Regeneration credit preview                                                                 | Lago + custom estimator                                      |
| 91-96   | Add/replace/edit/remove/trim/align audio                                                    | FFmpeg                                                       |
| 97      | Edited-video preview                                                                        | FFmpeg + custom browser player                               |
| 98      | Schedule edited video                                                                       | FFmpeg + Postiz                                              |
| 99      | Stock-video library                                                                         | Custom asset catalog / licensed media provider               |
| 100-103 | Own-video design, text/image/graphic overlays                                               | Fabric.js + FFmpeg                                           |
| 104-106 | Calendar, scheduled publishing, campaign scheduling                                         | Postiz                                                       |
| 107     | Approval before publishing                                                                  | Postiz + custom approval policy                              |
| 108-111 | Multiple accounts, crossposting, short-video distribution, target toggles                   | Postiz                                                       |
| 112-117 | Instagram, Facebook, LinkedIn, X, TikTok, YouTube                                           | Postiz                                                       |
| 118     | Google Business Profile publishing                                                          | Custom official-API adapter                                  |
| 119     | WordPress publishing                                                                        | GrapesJS + custom WordPress adapter                          |
| 120     | Email distribution / Mailchimp equivalent                                                   | listmonk (later: Mailchimp API connector / Mautic)           |
| 121     | Unified Insights dashboard                                                                  | Supabase + custom dashboard                                  |
| 122     | Social performance                                                                          | Postiz                                                       |
| 123     | Website analytics                                                                           | Matomo                                                       |
| 124     | Email performance                                                                           | listmonk or Mautic                                           |
| 125-129 | Platform summaries, drill-down, 7/30-day/year filters                                       | Postiz + custom dashboard                                    |
| 130     | Google Analytics connection                                                                 | Custom GA adapter                                            |
| 131-132 | Performance trends and recommendations                                                      | Langflow                                                     |
| 133-136 | Engagement learning, edit learning, voice refinement, future adaptation                     | LangGraph + Langfuse + stored metrics                        |
| 137-140 | Brainstorming and guided text/visual creation                                               | Langflow                                                     |
| 141-147 | Newsletters, press releases, case studies, briefs, landing copy, sales sheets, product copy | Langflow                                                     |
| 148     | Product photos                                                                              | ComfyUI                                                      |
| 149-151 | Facebook ad copy, YouTube scripts, X threads                                                | Langflow + Postiz                                            |
| 152-156 | Profile pictures, covers, banners, channel art, thumbnails, stickers                        | Fabric.js + ComfyUI                                          |
| 157     | Mobile creation workflows                                                                   | Custom responsive/PWA frontend                               |
| 158-159 | Video-to-content and one-to-many generation                                                 | Whisper + Langflow                                           |
| 160-162 | Website/document/blog repurposing                                                           | Firecrawl + Unstructured + Langflow                          |
| 163-164 | AI document editing and projects                                                            | Langflow + Supabase                                          |
| 165-167 | Brand workspaces, isolated kits, multi-brand operation                                      | Supabase                                                     |
| 168-169 | Team users and connected-account allowances                                                 | Postiz + custom entitlements                                 |
| 170-172 | Credits, different generation costs, top-ups                                                | Lago                                                         |
| 173-175 | Plan changes, billing, cancellation/reactivation                                            | Lago                                                         |
| 176-177 | SEO/AEO-oriented content                                                                    | Langflow + Firecrawl                                         |
| 178-180 | Automated Google/Meta ad campaigns                                                          | Google Ads SDK + Meta Business SDK + LangGraph               |
| 181     | Winning organic content to paid creative                                                    | Postiz + ad SDKs + custom scoring                            |
| 182     | Campaign landing pages                                                                      | GrapesJS or Mautic                                           |
| 183     | Human-finished content                                                                      | Human review process + approval UI                           |
| 184     | Guided discovery/onboarding                                                                 | Custom forms + Langflow                                      |
| 185     | Cross-channel growth reporting                                                              | Postiz + Matomo + listmonk + custom reporting                |
