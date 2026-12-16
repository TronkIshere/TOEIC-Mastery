# TOEIC-Mastery implementation report

**Status as of 16 December 2026. The Vietnamese application is live on GitHub Pages. Content release is gated.**

The local curriculum covers all five Word parts, with theory at 364 headings and 19 navigation headings. It contains 55 revised paragraphs across chapters 3, 4, 5 and 11. The local corpus also has 114 topic revisions and 418 staged mock replacements. Mocks 01 and 02 both have drafts for all 200 questions. Mock 02 has 54 recordings, six photographs, four graphics, and a 43:09.840 assembled Listening draft with all 100 response intervals. The public site serves the Vietnamese interface while the editorial corpus remains locked. [Editorial record](docs/content-editorial-round.md), [GitHub Pages](https://tronkishere.github.io/TOEIC-Mastery/)

## Delivered

- React, TypeScript, Vite and Tailwind CSS v4 application with Vietnamese navigation, a searchable Word curriculum, lazy-loaded theory and vocabulary, tense timelines, and an interactive guide to seven clause patterns with Vietnamese annotations.
- The theory library opens at the first lesson or resumes reading from IndexedDB. It supports shortcuts to labeled sections, accent-insensitive search in paragraphs and table rows, chapter progress, bookmarks and navigation to adjacent lessons. The private theory review inventory records every Word node and the source blocks shown under it.
- Chapter links scope practice and assessment to related groups from the Word hierarchy. An approved learning release can ship selected lessons and complete question groups separately from the mock exams. The release gate binds approval to the exact lesson, lexeme, question, answer and stimulus reviewed.
- Practice checks with option-level explanations and saved first answers, separate structure and topic tests, span-level scoring for an edited structure exercise, timed submission, flags, passage viewing, results, and error review.
- Learning statistics track each distinct question's earliest grade and score eligible holdout questions separately. Skill mastery uses the sample and accuracy thresholds in the master specification and flags repeated recent errors. New topic and mixed tests reserve the full session's question families in IndexedDB at creation, so concurrent tabs cannot claim the same holdout family.
- IndexedDB sessions and answer events, lesson bookmarks and progress, a spaced review schedule for vocabulary, history, settings, and JSON backup export and merge. Stale concurrent writes are rejected using the stored attempt sequence.
- A mock setup route and exam runtime for a future verified release. The runtime preloads checksummed media, starts Listening from an explicit action, uses cue-driven navigation and persists Reading’s 75-minute deadline. Candidate mocks stay locked.
- Reading review highlights cited excerpts in each source document after grading. The question player and review use accessible HTML tables when the stimulus supplies structured graphic data.
- Source validation and import commands, audit and release tooling, separate CI and Pages workflows, repository documentation, and an approved-file allowlist for the Pages artifact.
- The GitHub repository is named `TOEIC-Mastery`. The requested description, all 18 topics, and the live website link were applied and read back. [GitHub repository](https://github.com/TronkIshere/TOEIC-Mastery)

## Content and release gaps

| Acceptance gate | Verified inventory | Still required |
|---|---|---|
| Curriculum source | Original Word SHA-256 matches. The full curriculum preserves 383 headings, 127 tables and 3,293 exported blocks. `.content-audit/theory-review.json` records Word block IDs for each of the 364 theory headings. | Editorial approval of lessons and rule coverage. |
| Questions by category | 93 supplied packs with 300 draft records each. The 114 local editorial revisions retain original IDs and source references. This round replaced 36 repeated seed variants across six tense groups. | 300 independently meaningful, approved questions per category, with rewrites and replacements wherever drafts repeat a template. |
| Independent assessment | 189 family IDs shared between topic packs and mocks. After connecting families, repeated content, and stimuli, 104 components span topic packs and mocks, 40 span the seed’s draft topic pools, and 107 span mock forms. | Human semantic review, corrected families and holdout groups, and independent mock pools. |
| Full mocks | All 20 have the structural distribution 6/25/39/30/30/16/54 and 200 draft questions. Zero forms are approved or available for strict testing. | Editorial approval of 4,000 independently usable items, correct evidence and rationale, complete Listening and photo material, and required graphics. |
| Exam media | 126 draft group recordings and 21 visuals have checksum or decoding verification. Mocks 01 and 02 have continuous listening review tracks with timestamped cues. The 19 imported tracks in Mock 02 use Flite alongside the 35 existing Piper tracks. | Original or licensed media for the other forms, full listen-through, assessment pacing review and rights approval. |
| Deployment | The public application passed the production build and distribution audit, deployed to GitHub Pages, and passed a live Chrome test for navigation, refresh, and locked mocks. | An approved release bundle for the learning content. |

`.content-audit/content.md` and `.content-audit/content.json` contain the gaps for every category and mock. The current `.content-audit/near-duplicates.json` flags 401 question pairs for review based on shared choices, wording and blank completions. The browser preview reports available drafts. Release counts require owner or qualified-editor approval.

The five initial editorial revisions cover past-time evidence, object complements, article choice by sound, past deduction and a third-conditional result. The grammar references informed the explanations and are recorded next to each draft revision. [Cambridge grammar](https://dictionary.cambridge.org/uk/grammar/british-grammar/past-simple-present-perfect), [British Council clause structure](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns), [British Council past deductions](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/modals-deductions-about-past), [British Council conditionals](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/conditionals-third-mixed)

## Verification scope

- Clean `npm ci`, ESLint, TypeScript and all 8 unit tests passed. Both the authoring build and the Pages-base shell build passed. The public build passed the distribution audit.
- All 16 authoring and six public Playwright tests passed across Chromium and Firefox. Coverage includes chapter-scoped practice, a public lesson under a navigation-only parent, two-document evidence after grading and refresh, accessible graphic tables, deadline restoration, backup restore and responsive accessibility. Five release-validator tests cover the 200/100 thresholds, missing ancestors, edited payloads, misattributed reading evidence and draft exclusion.
- The deployed site was checked in Chrome for the seven clause patterns, keyboard access, an axe scan of the structure guide, the progress route and the locked draft manifest. [Pages deployment](https://github.com/TronkIshere/TOEIC-Mastery/actions/runs/49716679129)
- The source checker reads every question pack, every mock form and the original document hierarchy. All 113 question books were checked for corresponding original record IDs. Linguistic and explanation review remains pending for the corpus.
- The strict publication command returns failure with the supplied draft data. The learning-only export passed with a synthetic fixture. An actual release still requires qualified approval and any required media rights.
- Full-length Listening playback, audio failure recovery on physical devices, complete screen-reader coverage, and WebKit remain unverified. Unit tests exercise the deadline and section locks using synthetic data isolated from all published paths.
- Application features still short of the master specification include scheduled diagnostic recommendations, the complete set of Structure Lab task types and independently reviewed rubrics, full vocabulary metadata and pronunciation, local media pack import, accommodation modes, and offline pack management.
