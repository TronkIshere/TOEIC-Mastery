"""Validate a prepared release against explicit editorial and media records."""

import hashlib
import json
import re
import shutil
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

KEY = re.compile(r"[a-z0-9][a-z0-9-]*\Z")
MEDIA = re.compile(r"media/[a-z0-9][a-z0-9/_-]*\.(mp3|webp|jpg|png)\Z")
EXPECTED_PARTS = [part for part, total in enumerate((6, 25, 39, 30, 30, 16, 54), 1) for _ in range(total)]
LISTENING_MIN_MS = 2_550_000
LISTENING_MAX_MS = 2_850_000


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def key(value):
    require(isinstance(value, str) and KEY.fullmatch(value), f"Invalid stable key: {value!r}")
    return value


def existing(root, path):
    result = root / path
    require(result.is_file() and result.resolve().is_relative_to(root.resolve()), f"Missing or unsafe file: {path}")
    return result


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def review_digest(value):
    canonical = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def nonblank(value):
    return isinstance(value, str) and bool(value.strip())


def guide_body_valid(guide):
    examples = guide.get("examples")
    trap = guide.get("trap")
    return (
        nonblank(guide.get("goal"))
        and isinstance(examples, list) and len(examples) >= 2
        and all(isinstance(row, dict) and nonblank(row.get("en")) and nonblank(row.get("vi"))
                for row in examples)
        and len({row["en"].strip().casefold() for row in examples}) == len(examples)
        and isinstance(trap, dict) and nonblank(trap.get("text")) and nonblank(trap.get("why"))
    )


def table_valid(table):
    if not isinstance(table, dict) or not nonblank(table.get("title")):
        return False
    headers, rows = table.get("headers"), table.get("rows")
    return (isinstance(headers, list) and len(headers) >= 2 and all(nonblank(cell) for cell in headers)
            and isinstance(rows, list) and bool(rows)
            and all(isinstance(row, list) and len(row) == len(headers)
                    and all(isinstance(cell, str) for cell in row) for row in rows))


def verify_release(root, expected_skill_ids, expected_nodes, publish=False):
    manifest = read(root / "manifest.json")
    version = key(manifest["version"])
    require(manifest["status"] == "published" and not version.startswith("authoring-"), "Release manifest must be published")
    scope = manifest.get("scope", "complete")
    require(scope in {"learning", "complete"}, "Unknown release scope")
    learning_only = scope == "learning"
    require(not learning_only or manifest["mocks"] == [], "A learning release cannot include mock exams")
    release = root / "releases" / version
    rights = read(release / "rights.json")
    permitted = {
        record["id"] for record in rights
        if record["allowedDistribution"] is True and record.get("verifiedBy") and record.get("license")
        and record.get("author") and record.get("attribution")
        and record.get("category") in {"original-owner-content", "open-license-allowed"}
    }
    approved = {}
    for line in (root / "review-ledger.jsonl").read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        entry = json.loads(line)
        item = (entry["itemId"], entry["revision"])
        require(item not in approved, f"Duplicate approval for {item}")
        require(entry["status"] == "approved" and entry.get("reviewer") and entry.get("reviewedAt")
                and entry.get("reviewerRole") in {"owner", "qualified-editor"}
                and entry.get("sourceRefs") and not entry.get("blockedReasons")
                and entry.get("rightsId") in permitted and entry.get("semanticKey")
                and all(entry.get("checks", {}).get(check) == "pass" for check in
                        ("syntax", "semantics", "source", "rights")
                        + (() if learning_only else ("option-rationale", "independence"))),
                f"Editorial approval incomplete: {item}")
        approved[item] = entry

    nodes = read(release / "curriculum.json")
    node_ids = {n["id"] for n in nodes}
    required_nodes = [node for node in expected_nodes if not learning_only or node[0] in node_ids]
    require([(n["id"], n["parentId"], n["title"], n["level"], n["code"], n["ordinal"]) for n in nodes] == required_nodes
            and all(not n["parentId"] or n["parentId"] in node_ids for n in nodes),
            "Release curriculum does not match the original Word hierarchy or lacks a parent")
    lesson_ids = set()
    files = {root / "manifest.json", release / "rights.json", release / "curriculum.json"}
    media_registry_path = existing(release, "media-manifest.json")
    files.add(media_registry_path)
    practice_media = {asset["path"]: asset for asset in read(media_registry_path)}
    for path, asset in practice_media.items():
        require(MEDIA.fullmatch(path) and asset.get("rightsId") in permitted
                and asset.get("reviewStatus") == "approved" and asset.get("reviewedBy"),
                f"Practice media rights and review required for {path}")
        file = existing(root, path)
        require(file.stat().st_size == asset["bytes"] and sha256(file) == asset["sha256"],
                f"Practice media checksum or size mismatch for {path}")
        files.add(file)
    curriculum_ids = {node["id"] for node in nodes}
    for node in nodes:
        require(node["assessmentPolicy"] in {"learn-only", "container", "assessment"}, "Missing assessment policy")
        ident = key(node["id"])
        has_lesson = node.get("hasLesson", True)
        require(isinstance(has_lesson, bool), f"Invalid lesson availability for {ident}")
        if not has_lesson:
            require(learning_only and node["assessmentPolicy"] == "container"
                    and any(child["parentId"] == ident for child in nodes),
                    f"Only a curriculum parent may omit theory: {ident}")
            continue
        lesson_ids.add(ident)
        approval = approved.get((ident, node["revision"]))
        require(approval, f"Missing approved theory for {ident}")
        lesson_path = existing(release, f"lessons/{ident}.json")
        if learning_only:
            lesson = read(lesson_path)
            require(isinstance(lesson, list) and bool(lesson), f"Missing approved lesson blocks for {ident}")
            guides = [block for block in lesson if isinstance(block, dict) and block.get("kind") == "guide"]
            block_ids = {key(block.get("id")) for block in lesson if isinstance(block, dict)
                         and block.get("kind") in ("paragraph", "table")}
            require(approval.get("contentSha256") == review_digest(lesson)
                    and all(isinstance(block, dict) and key(block.get("id")) and not block.get("revisedDraft")
                            and block.get("status") in (None, "published")
                            and (block.get("kind") == "paragraph" and isinstance(block.get("text"), str) and block["text"].strip()
                                 or block.get("kind") == "table" and isinstance(block.get("rows"), list)
                                 and block["rows"] and all(isinstance(row, list) and row and
                                                          all(isinstance(cell, str) for cell in row)
                                                          for row in block["rows"])
                                  or block.get("kind") == "guide" and block.get("status") == "published"
                                  and block.get("sourceNodeId") == ident and block.get("sourceBlockId") in block_ids
                                  and block.get("ruleId") == f"rule-{block['sourceBlockId']}"
                                  and isinstance(block.get("related"), list)
                                  and all(related in curriculum_ids and related != ident for related in block["related"])
                                  and guide_body_valid(block))
                            for block in lesson)
                    and len({block["id"] for block in lesson}) == len(lesson),
                    f"Missing or changed approved lesson content for {ident}")
            require(len(guides) <= 1, f"Multiple study guides for {ident}")
            for guide in guides:
                if "audio" not in guide:
                    continue
                audio = guide["audio"]
                asset = practice_media.get(audio.get("path") if isinstance(audio, dict) else None, {})
                require(asset.get("mime") == "audio/mpeg" and isinstance(audio.get("transcript"), list)
                        and len(audio["transcript"]) >= 2
                        and ("table" not in audio or table_valid(audio["table"]))
                        and all(isinstance(line, dict) and all(nonblank(line.get(field)) for field in ("speaker", "en", "vi"))
                                for line in audio["transcript"]),
                        f"Unapproved lesson audio or missing transcript: {ident}")
        files.add(lesson_path)
    require(lesson_ids, "A release must include approved lessons")
    for ident in manifest["vocabNodes"]:
        require(ident in lesson_ids, f"Vocabulary references unavailable lesson {ident}")
        vocab_path = existing(release, f"vocab/{key(ident)}.json")
        for sense in read(vocab_path):
            approval = approved.get((sense["id"], sense["revision"]))
            require(approval and (not learning_only or approval.get("contentSha256") == review_digest(sense)),
                    f"Vocabulary sense is unreviewed or changed: {sense['id']}")
        files.add(vocab_path)

    family_pools = {}
    semantic_keys = set()
    item_ids = set()
    stimulus_pools = {}
    exact_items = set()
    downloaded_hashes = {asset["sha256"] for asset in practice_media.values()}

    def verify_item(q, entry, stimulus, effort):
        ident = key(q["id"])
        review = approved.get((ident, q["revision"]))
        require(review and review["semanticKey"] not in semantic_keys and ident not in item_ids,
                f"{ident}: unresolved editorial approval or reused reasoning")
        require(all(review["checks"].get(check) == "pass" for check in ("option-rationale", "independence"))
                and (not learning_only or review.get("contentSha256") == review_digest([q, entry, stimulus])),
                f"{ident}: question, answer or stimulus changed after approval, or review is incomplete")
        item_ids.add(ident)
        semantic_keys.add(review["semanticKey"])
        require(q["status"] == "published" and q["nodeIds"]
                and set(q["nodeIds"]) <= node_ids and q.get("ruleIds") and q.get("stem", "").strip(),
                f"{ident}: invalid published question or rule mapping")
        require(q.get("difficulty") in {"foundation", "standard", "advanced"} and q.get("difficultyVerified") is True,
                f"{ident}: unverified difficulty")
        options = q["options"]
        option_ids = {option["id"] for option in options}
        require(len(option_ids) == len(options) and 2 <= len(options) <= 4
                and len({o["text"].strip().casefold() for o in options}) == len(options)
                and entry["answerId"] in option_ids and set(entry["rationale"]) == option_ids
                and all(text.strip() for text in entry["rationale"].values())
                and all(isinstance(entry.get(name), str) and entry[name].strip() for name in
                        ("correctReasonVi", "ruleVi", "recognitionTipVi", "evidence", "sentenceTranslationVi")),
                f"{ident}: missing answer, translation, or explanation")
        if q.get("roleTask"):
            role_task = q["roleTask"]
            span_ids = {span["id"] for span in role_task["spans"]}
            role_ids = {role["id"] for role in role_task["roles"]}
            rubrics = entry.get("spanRubrics", [])
            require(q["type"] == "span-role" and len(span_ids) == len(role_task["spans"]) >= 2
                    and len(role_ids) == len(role_task["roles"]) >= 2 and rubrics
                    and all(set(rubric) == span_ids and set(rubric.values()) <= role_ids for rubric in rubrics),
                    f"{ident}: invalid sentence-role rubric")
        family = q["family"]
        require(family and family_pools.setdefault(family, effort) == effort, f"{ident}: family leaks between pools")
        stimulus_key = None
        if stimulus:
            table = stimulus.get("visualTable")
            if table is not None:
                require(isinstance(table, dict), f"{ident}: invalid accessible graphic table")
                title, headers, cells = table.get("title"), table.get("headers"), table.get("rows")
                require(q.get("part") != 1 and isinstance(title, str) and title.strip()
                        and isinstance(headers, list) and len(headers) >= 2 and isinstance(cells, list) and cells
                        and all(isinstance(header, str) and header.strip() for header in headers)
                        and all(isinstance(row, list) and len(row) == len(headers)
                                and all(isinstance(cell, str) for cell in row) for row in cells),
                        f"{ident}: invalid accessible graphic table")
            stimulus_key = json.dumps({
                "documents": [" ".join(d["text"].casefold().split()) for d in stimulus.get("documents", [])],
                "visual": stimulus.get("visual"), "visualTable": table, "spoken": stimulus.get("transcriptHash"),
            }, sort_keys=True)
            require(stimulus_pools.setdefault(stimulus_key, effort) == effort, f"{ident}: stimulus leaks between pools")
        if q.get("part") == 7:
            docs = {doc["id"]: doc["text"] for doc in (stimulus or {}).get("documents", [])}
            evidence = entry.get("documentEvidence")
            require(isinstance(evidence, dict) and evidence
                    and all(doc in docs and isinstance(excerpts, list) and excerpts
                            and all(isinstance(excerpt, str) and excerpt.strip() and excerpt in docs[doc]
                                    for excerpt in excerpts)
                            for doc, excerpts in evidence.items()),
                    f"{ident}: reading evidence is missing or points outside its cited document")
        signature = (
            " ".join(q["stem"].casefold().split()), tuple(sorted(" ".join(o["text"].casefold().split()) for o in options)),
            stimulus_key,
        )
        require(signature not in exact_items, f"{ident}: exact content duplicate")
        exact_items.add(signature)
        if q.get("part", 5) < 5:
            require(review["checks"].get("media") == "pass" and entry.get("transcript"),
                    f"{ident}: missing transcript or media review")

    skills = manifest["skills"]
    skill_ids = {s["id"] for s in skills}
    require(len(skill_ids) == len(skills) and skill_ids <= set(expected_skill_ids)
            and (learning_only or skill_ids == set(expected_skill_ids)),
            "Rule groups are unknown, duplicated or missing from a complete release")
    for skill in skills:
        ident = key(skill["id"])
        require(not learning_only or (skill.get("title", "").strip() and skill.get("kind", "").strip()
                                     and skill.get("target") == 300
                                     and set(skill["nodeIds"]) <= node_ids and set(skill["nodeIds"]) & lesson_ids),
                f"{ident}: missing link to an approved lesson")
        question_path = existing(release, f"questions/{ident}.json")
        answers_path = existing(release, f"answers/{ident}.json")
        files.update((question_path, answers_path))
        pack, answers = read(question_path), read(answers_path)
        if learning_only:
            require(set(pack) == {"questions", "stimuli"}
                    and set(pack["stimuli"]) == {q["stimulusId"] for q in pack["questions"] if q.get("stimulusId")},
                    f"{ident}: question pack contains material outside the reviewed items")
        count = Counter(q["pool"] for q in pack["questions"])
        require(set(count) == {"practice", "topic-test"} and count["practice"] >= 200 and count["topic-test"] >= 100
                and len(answers) == len(pack["questions"]) == skill["approved"]
                and skill["draftPractice"] == skill["draftTest"] == 0,
                f"{ident}: need at least 200 approved practice and 100 approved holdout questions")
        require(not learning_only or skill.get("families") == len({q["family"] for q in pack["questions"]}),
                f"{ident}: catalog family count differs from the question pack")
        for q in pack["questions"]:
            require(q["skill"] == ident, f"Skill mismatch: {q['id']}")
            stimulus = pack["stimuli"].get(q.get("stimulusId"))
            require(not q.get("stimulusId") or stimulus, f"Missing stimulus for {q['id']}")
            if q.get("part", 5) < 5:
                require(stimulus and practice_media.get(stimulus.get("audio"), {}).get("mime") == "audio/mpeg",
                        f"Reviewed practice audio required for {q['id']}")
            if stimulus and stimulus.get("visual"):
                require(practice_media.get(stimulus["visual"], {}).get("mime", "").startswith("image/"),
                        f"Reviewed practice visual required for {q['id']}")
            if q.get("part") == 1:
                require(stimulus.get("visual"), f"Reviewed practice photograph required for {q['id']}")
            verify_item(q, answers[q["id"]], stimulus, q["pool"])

    require(learning_only or sorted(m["id"] for m in manifest["mocks"]) == [f"mock-{i:02}" for i in range(1, 21)],
            "Need 20 distinct full mocks in a complete release")
    for form in manifest["mocks"]:
        ident = key(form["id"])
        require(form["ready"] is True and form["candidateRecords"] == 200, f"{ident} is not ready")
        exam_path = existing(release, f"mocks/{ident}/exam.json")
        answers_path = existing(release, f"mocks/{ident}/answers.json")
        files.update((exam_path, answers_path))
        exam, answers = read(exam_path), read(answers_path)
        require(exam["id"] == ident and exam.get("independenceVerified") is True
                and exam["readingMs"] == 4_500_000 and LISTENING_MIN_MS <= exam["listeningMs"] <= LISTENING_MAX_MS
                and [q["part"] for q in exam["questions"]] == EXPECTED_PARTS and len(answers) == 200,
                f"{ident}: exam structure, timing or independence invalid")
        assets = {asset["path"]: asset for asset in exam["assets"]}
        require(len(assets) == len(exam["assets"]), f"{ident}: duplicate asset path")
        for path, asset in assets.items():
            require(MEDIA.fullmatch(path) and asset.get("rightsId") in permitted and asset.get("reviewStatus") == "approved"
                    and asset.get("reviewedBy"), f"{ident}: media rights and review required for {path}")
            source = existing(root, path)
            require(source.stat().st_size == asset["bytes"] and sha256(source) == asset["sha256"],
                    f"{ident}: media checksum or size mismatch for {path}")
            if path != exam["samplePath"]:
                require(asset["sha256"] not in downloaded_hashes, f"{ident}: repeated exam asset {path}")
                downloaded_hashes.add(asset["sha256"])
            files.add(source)
        require(exam["samplePath"] != exam["audioPath"]
                and all(assets.get(path, {}).get("mime") == "audio/mpeg" for path in (exam["audioPath"], exam["samplePath"])),
                f"{ident}: missing Listening or volume sample")
        probe = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1",
             str(root / exam["audioPath"])], check=True, capture_output=True, text=True, timeout=30,
        )
        require(abs(float(probe.stdout) * 1000 - exam["listeningMs"]) <= 1000, f"{ident}: recorded length mismatch")
        grouped = defaultdict(list)
        for q in exam["questions"]:
            stimulus = exam["stimuli"].get(q.get("stimulusId"))
            if q["part"] != 5:
                require(stimulus, f"{ident}: group missing for {q['id']}")
                grouped[stimulus["id"]].append(q)
            require(len(q["options"]) == (3 if q["part"] == 2 else 4), f"Invalid exam option count at {q['id']}")
            verify_item(q, answers[q["id"]], stimulus, ident)
        count = Counter()
        for group_id, questions in grouped.items():
            stimulus = exam["stimuli"][group_id]
            part = questions[0]["part"]
            docs = len(stimulus.get("documents", []))
            require(all(q["part"] == part for q in questions), f"{group_id}: group spans Parts")
            if part < 7:
                require(len(questions) == {1: 1, 2: 1, 3: 3, 4: 3, 6: 4}[part], f"Invalid group size: {group_id}")
            else:
                count[docs] += len(questions)
            if part == 1:
                photo = stimulus.get("visual")
                require(assets.get(photo, {}).get("mime", "").startswith("image/"), f"{group_id}: no licensed photo")
                count["photos"] += 1
            if part in (3, 4) and stimulus.get("visual") in assets:
                require(assets[stimulus["visual"]]["mime"].startswith("image/")
                        and (stimulus.get("visualTable") or stimulus.get("visualDescription", "").strip()),
                        f"{group_id}: graphic needs an image and an accessible text equivalent")
                count["graphics"] += 1
            if part == 7 and docs > 1:
                require(sum(len(answers[q["id"]]["documentEvidence"]) > 1 for q in questions) >= 2,
                        f"{group_id}: insufficient cross-document evidence")
        require(count[1] == 29 and count[2] == 10 and count[3] == 15
                and count["graphics"] >= 2 and count["photos"] == 6, f"{ident}: reading sets, photos or graphics missing")
        cursor = 0
        shown = set()
        listening_ids = {q["id"] for q in exam["questions"][:100]}
        for cue in exam["cues"]:
            require(cursor <= cue["startMs"] < cue["endMs"] <= exam["listeningMs"] and cue["questionId"] in listening_ids,
                    f"{ident}: invalid Listening cue")
            cursor = cue["endMs"]
            shown.add(cue["questionId"])
        require(len(shown) >= 54, f"{ident}: too few Listening cue targets")

    require(sum(path.stat().st_size for path in files) <= 740_000_000, "Content exceeds the reserved Pages budget")
    if publish:
        target = Path("public/content")
        receipt = {}
        # Copy an explicit allowlist only. The source ledger and raw drafts stay outside Pages.
        for path in sorted(files, key=lambda p: p.name == "manifest.json"):
            dest = (Path("public") if path.relative_to(root).parts[0] == "media" else target) / path.relative_to(root)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            receipt[dest.relative_to("public").as_posix()] = sha256(dest)
        receipt_path = Path(".content-audit/release-receipt.json")
        receipt_path.parent.mkdir(exist_ok=True)
        receipt_path.write_text(json.dumps(receipt, sort_keys=True), encoding="utf-8")
    print(f"Release {version}: {len(lesson_ids)} approved lessons, {len(item_ids)} approved items, "
          f"{len(manifest['mocks'])} verified forms, {len(downloaded_hashes)} checked media files.")
