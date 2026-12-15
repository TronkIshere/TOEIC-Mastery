# TOEIC-Mastery implementation report

**Status as of 16 December 2026 — local authoring application runs, release remains blocked.**

The follow-up adds 21 topic revisions across three categories, 24 staged mock replacements, 22 draft audio clips, one generated photograph-style image, and one original graphic. The staged corpus and media remain outside the public artifact. The README now shows the Vietnamese interface and the local and planned public URLs. [Follow-up editorial record](docs/content-editorial-round.md)

## Delivered

- React, TypeScript, Vite and Tailwind CSS v4 application with Vietnamese navigation, a searchable Word curriculum, lazy-loaded theory and vocabulary, tense timelines, and accessible structure exercises.
- Practice checks with option-level explanations and saved first answers, separate structure and topic tests, span-level scoring for an edited structure exercise, timed submission, flags, passage viewing, results, and error review.
- IndexedDB sessions and answer events, lesson bookmarks and progress, a spaced review schedule for vocabulary, history, settings, and JSON backup export and merge. Stale concurrent writes are rejected using the stored attempt sequence.
- A mock setup route and exam runtime for a future verified release. The runtime preloads checksummed media, starts Listening from an explicit action, uses cue-driven navigation and persists Reading’s 75-minute deadline. Candidate mocks stay locked.
- Source validation and import commands, audit and release tooling, separate CI and Pages workflows, repository documentation, and an approved-file allowlist for the Pages artifact.
- The GitHub repository is named `TOEIC-Mastery`. The requested description and all 18 topics were applied and read back. Source changes are in the workspace, and GitHub Pages deployment remains pending. [GitHub repository](https://github.com/TronkIshere/TOEIC-Mastery)

## Content and release gaps

| Acceptance gate | Verified inventory | Still required |
|---|---|---|
| Curriculum source | Original Word SHA-256 matches. 383 headings, 127 tables, and 3,293 exported blocks. | Editorial approval of lessons and rule coverage. |
| Questions by category | 93 supplied packs with 300 draft records each. Twenty-six local editorial revisions retain original IDs and source references. Zero approved questions. | 300 independently meaningful, approved questions per category. Minimum gap across the 93 supplied categories is 27,900 approvals, with rewrites and replacements needed wherever drafts repeat a template. |
| Independent assessment | 189 family IDs shared between topic packs and mocks. After connecting families, repeated content, and stimuli, 104 components span topic packs and mocks, 40 span the seed’s draft topic pools, and 107 span mock forms. | Human semantic review, corrected families and holdout groups, and independent mock pools. |
| Full mocks | All 20 have the structural distribution 6/25/39/30/30/16/54 and 200 draft questions. Zero forms are approved or available for strict testing. | Editorial approval of 4,000 independently usable items, correct evidence and rationale, complete Listening and photo material, and required graphics. |
| Exam media | Zero assets cleared for release. The follow-up has 22 recordings and two visuals with technical verification. The source seed's baseline remains 1,080 Listening groups and 120 photo briefs. | Original or licensed media for the remaining groups, cue and transcript alignment, full listen-through and visual review, and rights approval. |
| Deployment | Local Pages-base build and distribution audit pass for the release shell. | A fully approved release bundle and a successful GitHub Pages run. |

`.content-audit/content.md` and `.content-audit/content.json` contain the gaps for every category and mock. `.content-audit/near-duplicates.json` flags 412 additional question pairs for review based on shared choices, wording and blank completions. The browser preview reports available drafts. Release counts require owner or qualified-editor approval.

The five initial editorial revisions cover past-time evidence, object complements, article choice by sound, past deduction and a third-conditional result. The grammar references informed the explanations and are recorded next to each draft revision. [Cambridge grammar](https://dictionary.cambridge.org/uk/grammar/british-grammar/past-simple-present-perfect), [British Council clause structure](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns), [British Council past deductions](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/modals-deductions-about-past), [British Council conditionals](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/conditionals-third-mixed)

## Verification scope

- Clean `npm ci`, ESLint, TypeScript and all 6 unit tests passed. Both the authoring build and the Pages-base shell build passed. The updated 576,610-byte shell passed the distribution audit.
- All 14 Playwright tests passed across Chromium and Firefox. Coverage includes a deep link to 3.5, keyboard selection, persisted responses and errors, structure grading, delayed answer loading, deadline restoration and auto-submit, backup restore in a fresh context, a mobile axe check and responsive checks at 360, 768, 1366 and 1920px.
- The source checker reads every question pack, every mock form and the original document hierarchy. All 113 question books were checked for corresponding original record IDs. Linguistic and explanation review remains pending for the corpus.
- The strict publication command returns failure with the supplied draft data. The positive release path requires independent approval records and media and remains unverified against a completed release.
- Full-length Listening playback, audio failure recovery on physical devices, complete screen-reader coverage, and WebKit remain unverified. Unit tests exercise the deadline and section locks using synthetic data isolated from all published paths.
- Application features still short of the master specification include full multi-skill mastery and diagnostic scheduling, the complete set of Structure Lab task types and independently reviewed rubrics, full vocabulary metadata and pronunciation, local media pack import, accommodation modes, and offline pack management.
