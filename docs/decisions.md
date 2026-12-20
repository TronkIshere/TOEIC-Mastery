# Architecture decisions

## Static delivery and local progress

Next.js Pages Router exports one directory per public route for GitHub Pages. The export includes lesson text, navigation, canonical metadata and a sitemap. The source of each route is under `src/pages`. The shared shell loads the interactive course and progress after hydration. Local sessions use query IDs so private data never enters the static export. Old hash links redirect in the browser. Dexie owns the IndexedDB boundary. Attempt updates compare the stored sequence and commit the checkpoint, first-grade events and review changes in one transaction. A checksum covers the backup payload, and a transactional merge retains a local copy when an attempt conflicts. Authoring and release pack versions are attached to attempts. Completed results retain question and explanation snapshots.

The Pages workflow can ship the application with its public study guide or include an approved content bundle. The application-only build rejects generated content and media directories. For a content build, Actions reads the bundle and source from the private repository named by `TOEIC_CONTENT_REPOSITORY`. `TOEIC_CONTENT_REF` selects the version to check out, and `TOEIC_CONTENT_TOKEN` grants read access. The build requires the release verifier and the distribution receipt.

The default build ships `public/study/`. Its manifest points to study lessons, practice questions and vocabulary. Study questions keep their own status and identifiers. The app scopes statistics to the active content channel, and uses `studyPlayable` to enable timed practice mocks. The editor preview uses `previewReady` and approved releases use `ready`. The dashboard, mock library and source page share the same counts. The distribution audit verifies the study file inventory and checksums.

GitHub Pages can replace hashed JavaScript chunks during a deployment. When the browser cannot load a route module, the app requests a fresh entry document once and retains the current URL. A manual retry remains available, including from an exam route.

## Answer and media boundaries

Question packs contain prompts and choices. The browser requests keys when checking practice answers, after test submission, or when matching a review exercise to a previously observed error code. People with access to deployed static files can inspect answer assets. Strict Listening uses a preflight-verified source recording and cue sheet. The browser locks Listening responses when the recording ends and persists a deadline 75 minutes from the transition. Closing the playback tab or reloading during Listening requires recovery through a new attempt or marking the affected attempt interrupted. Reading restores its persisted deadline.

## Source files and approved release layout

The Word document, original question books, seed JSONL and candidate mocks are editorial inputs. The import command reads the verified seed IDs and writes a local preview to `.authoring/content/`. The preview retains one candidate group per seed family and assigns each connected family or stimulus component to one local preview pool. The release verifier requires separate editorial approval of each revision.

The release validator accepts an independently prepared `content/release/` directory. Its `manifest.json` lists the version, skill counts, vocabulary nodes and twenty ready mocks. Place the curriculum, lessons, vocabulary, rights registry, topic question and answer packs, and mock exam and answer packs in `releases/<version>/`. Place encoded audio and image assets under `media/`. The runtime shapes are in `src/content.ts`. The release validator also requires source, rights and review fields that the runtime does not render.

`review-ledger.jsonl` supplies a named owner or qualified editor, assessed revision, review date, source references, rights ID, semantic key and explicit check results. Original and allowed open-license assets need attribution, permission and a recorded reviewer. The validator checks the allocation against source IDs, minimum practice and holdout counts, families, stimuli, exact content signatures, mock group sizes, media hashes, cue bounds and the listening duration measured by ffprobe. Only validated files are copied. The release ledger stays outside the Pages artifact, and the distribution audit checks its files against a generated receipt. Results from unpublished packs are local editorial evidence.
