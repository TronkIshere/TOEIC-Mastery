"""Compile editorial previews, audit source inventories, and block unsafe releases."""

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote, urlsplit
from editorial_part2 import load_replacements, matching_draft_media
from editorial_talks import load_groups, matching_assets, stimulus_words
from editorial_visuals import load_visual_replacements, matching_visual_drafts
from import_mock02_delivery import received_group_recordings
from lesson_guides import load_guides
from preview_mocks import compile_internal_mock, internal_mock_handoffs
from verify_release import sha256, verify_release

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
CONTENT = Path("content")
AUDIT = Path(".content-audit")
PARTS = {1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54}


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def rows(path):
    return [json.loads(line) for line in Path(path).read_text(encoding="utf-8").splitlines() if line.strip()]


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def digest(data):
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def candidate_near_duplicates(banks, component):
    """Suggest different-component pairs with similar stems and identical choices."""
    candidates = []
    for skill, bank in banks.items():
        by_choices = defaultdict(list)
        seen = set()
        for q in bank:
            signature = (component(q), q["variantFamilyId"])
            if signature in seen:
                continue
            seen.add(signature)
            choices = tuple(sorted(normalized(option["text"]) for option in q["options"]))
            stem = normalized(q["stem"])
            tokens = re.findall(r"\w+|___", stem)
            shingles = set(zip(tokens, tokens[1:]))
            tail = stem.partition("___")[2].strip()
            core = tail if len(tail.split()) >= 3 else None
            if shingles:
                by_choices[choices].append((signature[0], q["id"], shingles, core))
        for same_choices in by_choices.values():
            for i, (group, ident, shingles, core) in enumerate(same_choices):
                for other_group, other, other_shingles, other_core in same_choices[:i]:
                    if other_group == group:
                        continue
                    combined = len(shingles | other_shingles)
                    similarity = len(shingles & other_shingles) / combined
                    if similarity >= 0.65 or (core and core == other_core):
                        candidates.append({"skill": skill, "items": [ident, other], "similarity": round(similarity, 3),
                                           "sameBlankCompletion": bool(core and core == other_core)})
    return sorted(candidates, key=lambda pair: -pair["similarity"])


def components(groups):
    """Union family, stimulus and identical question signatures across the entire seed."""
    parent = {}

    def find(value):
        root = parent.setdefault(value, value)
        while root != parent[root]:
            parent[root] = parent[parent[root]]
            root = parent[root]
        return root

    for questions, stimuli in groups:
        stimulus_hashes = {
            ident: digest({
                "part": item["part"],
                "text": [normalized(d["text"]) for d in item.get("documents", [])],
                "audio": [normalized(d["text"]) for d in item.get("audioTranscript", [])],
            })
            for ident, item in stimuli.items()
        }
        for q in questions:
            root = find("family:" + q["variantFamilyId"])
            key = q.get("stimulusId")
            signature = digest([
                normalized(q["stem"]),
                sorted(normalized(o["text"]) for o in q["options"]),
                stimulus_hashes.get(key),
            ])
            parent[find("item:" + signature)] = root
            if key:
                parent[find("stimulus:" + stimulus_hashes[key])] = root
    return lambda q: find("family:" + q["variantFamilyId"])


def verify_exam(exam):
    identifier = exam["id"]
    questions = exam["questions"]
    stimuli = {s["id"]: s for s in exam["stimuli"]}
    grouped = defaultdict(list)
    for q in questions:
        if q["part"] != 5:
            grouped[q["stimulusId"]].append(q)
    if (len(grouped) != len(stimuli) or Counter(q["part"] for q in questions) != PARTS
            or [q["part"] for q in questions] != sorted(q["part"] for q in questions)
            or exam["readingSeconds"] != 4500):
        raise ValueError(f"{identifier}: invalid section blueprint")
    reading = Counter()
    for ident, group in grouped.items():
        stimulus = stimuli[ident]
        part = stimulus["part"]
        count = len(group)
        documents = len(stimulus.get("documents", []))
        numbers = [q["number"] for q in group]
        if (any(q["part"] != part for q in group)
                or numbers != list(range(numbers[0], numbers[0] + count))
                or (part <= 6 and count != {1: 1, 2: 1, 3: 3, 4: 3, 6: 4}[part])):
            raise ValueError(f"{identifier}: invalid group {ident}")
        if part == 7:
            if documents == 1 and 2 <= count <= 4:
                reading["single-questions"] += count
            elif documents in (2, 3) and count == 5:
                reading[documents] += 1
            else:
                raise ValueError(f"{identifier}: invalid reading group {ident}")
    if reading != {"single-questions": 29, 2: 2, 3: 3}:
        raise ValueError(f"{identifier}: invalid Part 7 blueprint")


def load_seed():
    manifest = read(CONTENT / "manifest.json")
    curriculum = read(CONTENT / "source/curriculum.json")
    blocks = rows(CONTENT / "source/blocks.jsonl")
    vocab = rows(CONTENT / "source/vocabulary.jsonl")
    banks = {b["id"]: rows(b["path"]) for b in manifest["buckets"]}
    practice = {s["id"]: s for s in rows(CONTENT / "stimuli/practice-stimuli.jsonl")}
    exams = [read(p) for p in sorted((CONTENT / "exams").glob("mock-*.json"))]
    return manifest, curriculum, blocks, vocab, banks, practice, exams


def verify_curriculum(curriculum, blocks):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(CONTENT / "source" / curriculum["sourceFile"]) as docx:
        root = ET.fromstring(docx.read("word/document.xml"))
    extracted = []
    word_blocks = []
    parents = {}
    body = root.find("w:body", ns)
    node_id = None

    def word_text(element):
        prefix = "{" + ns["w"] + "}"
        separate = {prefix + "br": "\n", prefix + "cr": "\n"}
        return "".join((run.text or "") if run.tag == prefix + "t" else separate.get(run.tag, "")
                       for run in element.iter()).strip()

    for ordinal, element in enumerate(body):
        style = element.find("w:pPr/w:pStyle", ns)
        match = re.fullmatch(r"Heading([123])", style.get("{" + ns["w"] + "}val", "")) if style is not None else None
        if match:
            level = int(match[1])
            node_id = f"h{ordinal:04}"
            extracted.append((node_id, ordinal, level, parents.get(level - 1), word_text(element)))
            parents[level] = node_id
        tag = element.tag.rsplit("}", maxsplit=1)[-1]
        if node_id is None:
            continue
        block_id = f"b{ordinal:04}"
        if tag == "p":
            word_blocks.append((block_id, node_id, "paragraph", word_text(element)))
        elif tag == "tbl":
            cells = [[word_text(cell).replace("\u200b", "") for cell in row.findall("w:tc", ns)]
                     for row in element.findall("w:tr", ns)]
            word_blocks.append((block_id, node_id, "table", cells))
    expected = [(h["id"], h["ordinal"], h["level"], h["parentId"], h["title"]) for h in curriculum["headings"]]
    if extracted != expected:
        first = next(((a, b) for a, b in zip(extracted, expected) if a != b), None)
        raise ValueError(f"Original Word heading hierarchy differs from the seed: {first!r}")
    saved_blocks = [(b["id"], b.get("nodeId"), b["kind"], b.get("rows") if b["kind"] == "table" else b.get("text"))
                    for b in blocks]
    if saved_blocks != word_blocks or len(blocks) != 3293:
        first = next((actual[0] for actual, source in zip(saved_blocks, word_blocks) if actual != source), None)
        raise ValueError(f"Source paragraphs or table cells differ from Word at {first or 'block count'}")


def stage_lesson_revisions(curriculum, blocks, edits):
    originals = {block["id"]: block for block in blocks}
    codes = {node["id"]: node["code"] or node["id"] for node in curriculum["headings"]}
    revised = {}
    for ident, edit in edits.items():
        source = originals.get(ident, {})
        refs = edit.get("sourceRefs", [])
        node_id = source.get("nodeId")
        if (not source or not node_id or node_id != edit.get("nodeId") or edit.get("status") != "draft"
                or codes.get(node_id) not in refs
                or not any(ref.startswith("https://") for ref in refs)):
            raise ValueError(f"Draft lesson revision lacks a matching Word block or source reference: {ident}")
        if source["kind"] == "table":
            rows = [row.copy() for row in source["rows"]]
            seen = set()
            if not edit.get("cells"):
                raise ValueError(f"Draft table revision has no changed cells: {ident}")
            for cell in edit["cells"]:
                row, column = cell["row"], cell["column"]
                if (type(row) is not int or type(column) is not int or (row, column) in seen
                        or not 0 <= row < len(rows) or not 0 <= column < len(rows[row])
                        or rows[row][column] != cell["originalText"]
                        or not cell["text"].strip() or cell["text"] == cell["originalText"]):
                    raise ValueError(f"Draft table revision lacks a matching Word cell: {ident} [{row}, {column}]")
                rows[row][column] = cell["text"]
                seen.add((row, column))
            revised[ident] = {**source, "rows": rows, "revisedDraft": True}
        else:
            if (source["kind"] != "paragraph" or source.get("style", "").startswith("Heading")
                    or not source["text"].strip() or source["text"] != edit.get("originalText")
                    or not edit.get("text", "").strip() or edit["text"] == source["text"]):
                raise ValueError(f"Draft lesson revision lacks a matching Word paragraph: {ident}")
            revised[ident] = {**source, "text": edit["text"], "revisedDraft": True}
    return [revised.get(block["id"], block) for block in blocks]


def lesson_blocks(blocks):
    return (block for block in blocks if block["nodeId"] and not block.get("style", "").startswith("Heading")
            and (block.get("rows") if block["kind"] == "table" else block.get("text", "").strip()))


def has_four_choices(question):
    options = question["options"]
    reasons = question["reasonsVi"]
    return (
        set(options) == set(reasons) == set("ABCD")
        and question["answer"] in options
        and len({normalized(text) for text in options.values() if text.strip()}) == 4
        and len({normalized(reason) for reason in reasons.values() if len(reason.split()) >= 4}) == 4
        and bool(question["translationVi"].strip())
    )


def sentence_replacements(curriculum, exams):
    forms = {form["id"]: {q["id"]: q for q in form["questions"] if q["part"] == 5} for form in exams}
    codes = {heading["code"] for heading in curriculum["headings"]}
    seen = {"family": set(), "prompt": set()}
    replacements = []
    for path in sorted((CONTENT / "editorial").glob("mock-??-part-5-replacements.json")):
        form = path.stem.removesuffix("-part-5-replacements")
        batch = read(path)
        if form not in forms or (batch["status"], batch["exam"], batch["revision"], batch["part"]) != ("draft", form, 2, 5):
            raise ValueError(f"Part 5 must remain a revision of the {form} draft")
        source = forms[form]
        items = batch["items"]
        if [q["id"] for q in items] != sorted(source) or len(items) != 30:
            raise ValueError(f"Expected the full original Q101–Q130 range for Part 5 of {form}")
        if len({normalized(q["focus"]) for q in items}) != len(items):
            raise ValueError(f"Repeated Part 5 task focus in {form}")
        for q in items:
            prompt = normalized(q["prompt"])
            evidence = [normalized(fragment) for fragment in q["evidence"].split(";")]
            if (q["sourceCode"] not in codes or q["prompt"].count("___") != 1
                    or not has_four_choices(q) or any(not part or part not in prompt for part in evidence)
                    or q["family"] == source[q["id"]]["variantFamilyId"]):
                raise ValueError(f"Invalid evidence, source, options or family for {q['id']}")
            for field, values in seen.items():
                value = normalized(q[field])
                if not value or value in values:
                    raise ValueError(f"Repeated Part 5 {field} in {q['id']}")
                values.add(value)
        if sorted(Counter(q["answer"] for q in items).values()) != [7, 7, 8, 8]:
            raise ValueError(f"Balance four keyed letters in the complete Part 5 draft for {form}")
        replacements.extend(items)
    return replacements


def mock_reading_groups(exams, part):
    forms = {exam["id"]: exam for exam in exams}
    replacements = []
    for path in sorted((CONTENT / "editorial").glob(f"mock-??-part-{part}-replacements.json")):
        exam_id = path.stem.removesuffix(f"-part-{part}-replacements")
        batch = read(path)
        if exam_id not in forms or (batch["status"], batch["exam"], batch["revision"], batch["part"]) != ("draft", exam_id, 2, part):
            raise ValueError(f"Part {part} must remain a revision of the {exam_id} draft")
        exam = forms[exam_id]
        source = defaultdict(list)
        documents = {s["id"]: s["documents"] for s in exam["stimuli"] if s["part"] == part}
        for question in exam["questions"]:
            if question["part"] == part:
                source[question["stimulusId"]].append(question)
        groups = batch["groups"]
        if [group["id"] for group in groups] != list(source):
            raise ValueError(f"Expected the original Part {part} groups in order for {exam_id}")
        original_items = {q["id"]: q for members in source.values() for q in members}
        if [q["id"] for group in groups for q in group["items"]] != list(original_items):
            raise ValueError(f"Expected the original Part {part} questions in order for {exam_id}")
        for group in groups:
            items = group["items"]
            single_passage = part == 7 and len(documents[group["id"]]) == 1
            expected_sizes = range(2, 5) if single_passage else (len(source[group["id"]]),)
            if (len(items) not in expected_sizes
                    or any(group["family"] == original_items[q["id"]]["variantFamilyId"] for q in items)):
                raise ValueError(f"Invalid Part {part} question order or family for {group['id']}")
            if [doc["id"] for doc in group["documents"]] != [doc["id"] for doc in documents[group["id"]]]:
                raise ValueError(f"Invalid Part {part} document IDs for {group['id']}")
            if any(not doc["title"].strip() or not doc["text"].strip() for doc in group["documents"]):
                raise ValueError(f"Empty Part {part} passage for {group['id']}")
        replacements.extend(groups)
    if len({group["family"] for group in replacements}) != len(replacements):
        raise ValueError(f"Part {part} passages need distinct families")
    return replacements


def verify_text_completion(groups):
    for group in groups:
        text = group["documents"][0]["text"]
        items = group["items"]
        markers = [int(value) for value in re.findall(r"\[(\d+)\]", text)]
        if len(text.split()) < 90 or markers != [1, 2, 3, 4] or [q["blank"] for q in items] != markers:
            raise ValueError(f"Invalid Part 6 passage or blank order for {group['id']}")
        for q in items:
            evidence = q["evidence"]
            if not has_four_choices(q) or not evidence or any(not part.strip() or part not in text for part in evidence):
                raise ValueError(f"Invalid Part 6 options or evidence for {q['id']}")
        inserts = [q for q in items if all(text.endswith((".", "?", "!")) for text in q["options"].values())]
        if len(inserts) != 1:
            raise ValueError(f"Expected one sentence insertion in {group['id']}")


def verify_reading_comprehension(groups):
    for group in groups:
        passages = {doc["id"]: doc["text"] for doc in group["documents"]}
        if len(passages) > 1 and sum(len(q["evidence"]) > 1 for q in group["items"]) < 2:
            raise ValueError(f"Expected cross-document reasoning in {group['id']}")
        for q in group["items"]:
            if not has_four_choices(q) or not q["prompt"].strip() or not q["evidence"]:
                raise ValueError(f"Invalid Part 7 options, question or evidence for {q['id']}")
            for doc_id, evidence in q["evidence"].items():
                if doc_id not in passages or not evidence or any(not part.strip() or part not in passages[doc_id] for part in evidence):
                    raise ValueError(f"Unmatched Part 7 evidence for {q['id']} in document {doc_id}")
            if set(q["options"].values()) == {"[1]", "[2]", "[3]", "[4]"}:
                markers = re.findall(r"\[(\d+)\]", "\n".join(passages.values()))
                if markers != ["1", "2", "3", "4"]:
                    raise ValueError(f"Unmatched Part 7 insertion markers for {q['id']}")


def stage_topic_revisions(banks, edits):
    originals = {q["id"]: q for questions in banks.values() for q in questions}
    revised = {}
    for ident, edit in edits.items():
        question = originals.get(ident)
        if question is None or edit.get("originId") != ident or edit.get("status") != "draft" or (
            edit.get("revision", 0) <= question["revision"]
        ):
            raise ValueError(f"Invalid draft revision {ident}")
        options = question["options"]
        if "options" in edit:
            option_ids = {option["id"] for option in options}
            if (set(edit["options"]) != option_ids or set(edit["rationale"]) != option_ids
                    or edit.get("answerId") not in option_ids
                    or len({normalized(text) for text in edit["options"].values()}) != len(option_ids)):
                raise ValueError(f"Invalid revised options or answer for {ident}")
            options = [{**option, "text": edit["options"][option["id"]]} for option in options]
        stem = edit.get("stem", question["stem"])
        family = question["variantFamilyId"]
        if "candidateFamily" in edit:
            explanation = edit.get("explanation", {})
            evidence = explanation.get("evidence", "")
            if (edit["candidateFamily"] != f"editorial-{ident}" or question.get("stimulusId")
                    or normalized(stem) == normalized(question["stem"]) or "options" not in edit
                    or not edit.get("editorialFocus", "").strip() or not edit.get("sourceRefs")
                    or not evidence.strip() or evidence not in stem
                    or not all(explanation.get(field, "").strip() for field in (
                        "correctReasonVi", "sentenceTranslationVi", "ruleVi", "recognitionTipVi"))):
                raise ValueError(f"New draft family needs a standalone rewrite with exact evidence: {ident}")
            family = edit["candidateFamily"]
        revised[ident] = {**question, "stem": stem, "options": options, "variantFamilyId": family}
    return {bank: [revised.get(q["id"], q) for q in questions] for bank, questions in banks.items()}


def audit(seed, edits):
    manifest, curriculum, blocks, _, banks, practice, exams = seed
    all_banks = [q for questions in banks.values() for q in questions]
    all_mock = [q for exam in exams for q in exam["questions"]]
    grouped = [(all_banks, practice)] + [
        (e["questions"], {s["id"]: s for s in e["stimuli"]}) for e in exams
    ]
    component = components(grouped)
    mock_components = defaultdict(set)
    for e in exams:
        verify_exam(e)
        for question in e["questions"]:
            mock_components[component(question)].add(e["id"])
    bank_components = defaultdict(set)
    for q in all_banks:
        bank_components[component(q)].add(q["pool"])
    replacements = load_replacements()
    draft_clips = matching_draft_media(replacements)
    staged = {q["id"]: (q["family"], q, {"audioTranscript": [{"text": q["prompt"]}, *[
        {"text": q["options"][option], "optionId": option} for option in ("A", "B", "C")
    ]]}) for q in replacements["items"]}
    mock_1_visuals = load_visual_replacements()
    visual_draft_files = matching_visual_drafts(mock_1_visuals)
    staged_visual_ids = []
    for group in mock_1_visuals["groups"]:
        transcript = group["dialogue"] + [{"text": q["prompt"]} for q in group["questions"]]
        if group["part"] == 1:
            transcript += [{"text": value} for value in group["questions"][0]["options"].values()]
        for q in group["questions"]:
            staged[q["id"]] = (group["family"], q, {"audioTranscript": transcript})
            staged_visual_ids.append(q["id"])
    listening_drafts = {(e["id"], part): groups for e in exams for part in (1, 3, 4)
                        if (groups := load_groups(part, e["id"]))}
    listening_assets = {(form, part): matching_assets(part, groups, form)
                        for (form, part), groups in listening_drafts.items()}
    for (_, part), groups in listening_drafts.items():
        for group in groups:
            transcript = [{"text": text} for text in stimulus_words(part, group)]
            for q in group["questions"]:
                staged[q["id"]] = (group["family"], q, {"audioTranscript": transcript})
    sentence_drafts = sentence_replacements(curriculum, exams)
    for q in sentence_drafts:
        staged[q["id"]] = (q["family"], q, None)
    completion_drafts = mock_reading_groups(exams, 6)
    reading_drafts = mock_reading_groups(exams, 7)
    verify_text_completion(completion_drafts)
    verify_reading_comprehension(reading_drafts)
    for group in (*completion_drafts, *reading_drafts):
        for q in group["items"]:
            question = {**q, "prompt": f"Choose the best option for [{q['blank']}]."} if "blank" in q else q
            staged[q["id"]] = (group["family"], {**question, "stimulusId": group["id"]}, {"documents": group["documents"]})
    alternate_mock_groups = []
    for exam in exams:
        stimuli = {s["id"]: s for s in exam["stimuli"]}
        questions = []
        for source in exam["questions"]:
            if source["id"] not in staged:
                questions.append(source)
                continue
            family, replacement, stimulus_patch = staged[source["id"]]
            question = {**source, "variantFamilyId": family, "stem": replacement["prompt"],
                        "options": [{"id": k, "text": v} for k, v in replacement["options"].items()]}
            if stimulus_patch is not None:
                stimulus_id = replacement.get("stimulusId", question["stimulusId"])
                question["stimulusId"] = stimulus_id
                stimuli[stimulus_id] = {**stimuli[stimulus_id], **stimulus_patch}
            questions.append(question)
        alternate_mock_groups.append((questions, stimuli))
    staged_component = components([(all_banks, practice), *alternate_mock_groups])
    staged_mock_groups = defaultdict(set)
    for exam, (questions, _) in zip(exams, alternate_mock_groups, strict=True):
        for question in questions:
            staged_mock_groups[staged_component(question)].add(exam["id"])
    staged_topic_groups = {staged_component(q) for q in all_banks}
    shared_staged_groups = {group for group, forms in staged_mock_groups.items() if len(forms) > 1 or group in staged_topic_groups}
    staged_count = sum(
        staged_component(q) not in shared_staged_groups for group, _ in alternate_mock_groups
        for q in group if q["id"] in staged
    )
    if staged_count != len(staged):
        raise ValueError("A staged mock replacement is connected to a topic pack or a different mock")
    new_topic_families = [q for q in all_banks if "candidateFamily" in edits.get(q["id"], {})]
    if new_topic_families:
        topic_connections = Counter(staged_component(q) for q in all_banks)
        for q in new_topic_families:
            group = staged_component(q)
            if topic_connections[group] != 1 or group in staged_mock_groups:
                raise ValueError(f"The standalone topic draft shares content with another item: {q['id']}")
    theory_nodes = defaultdict(list)
    for block in lesson_blocks(blocks):
        theory_nodes[block["nodeId"]].append(block)
    report = {
        "status": "blocked",
        "requiredTopics": len(banks),
        "seedRecords": len(all_banks) + len(all_mock),
        "sourceHeadings": len(curriculum["headings"]),
        "sourceBlocks": len(blocks),
        "theoryAvailableHeadings": len(theory_nodes),
        "theoryNavigationHeadings": len(curriculum["headings"]) - len(theory_nodes),
        "localDraftLessonBlocks": [b["id"] for b in blocks if b.get("revisedDraft")],
        "approvedTopics": 0,
        "approvedItems": 0,
        "approvedMockItems": 0,
        "readyMockForms": 0,
        "readyMediaAssets": 0,
        "localDraftTopicRevisions": len(edits),
        "isolatedNewTopicDraftFamilies": len(new_topic_families),
        "isolatedMockPart2Drafts": len(replacements["items"]),
        **{f"isolatedMockPart{part}Drafts": sum(len(group["questions"])
                                             for (_, group_part), groups in listening_drafts.items()
                                             if part == group_part for group in groups)
           for part in (1, 3, 4)},
        "isolatedMockPart5Drafts": len(sentence_drafts),
        "isolatedMockPart6Drafts": sum(len(group["items"]) for group in completion_drafts),
        "isolatedMockPart7Drafts": sum(len(group["items"]) for group in reading_drafts),
        "isolatedMockVisualDraftItems": len(staged_visual_ids),
        "checksumMatchedDraftPart2Audio": len(draft_clips),
        "checksumMatchedMock01VisualAndAudio": len(visual_draft_files),
        **{f"checksumMatchedMock{form[-2:]}Part{part}Media": len(assets)
           for (form, part), assets in listening_assets.items()},
        "mockPracticeFamilyOverlap": len(
            {q["variantFamilyId"] for q in all_banks} & {q["variantFamilyId"] for q in all_mock}
        ),
        "mockPracticeComponentOverlap": len(mock_components.keys() & bank_components.keys()),
        "stagedMockPracticeComponentOverlap": len(staged_mock_groups.keys() & staged_topic_groups),
        "componentsAcrossMockForms": sum(len(forms) > 1 for forms in mock_components.values()),
        "stagedComponentsAcrossMockForms": sum(len(forms) > 1 for forms in staged_mock_groups.values()),
        "componentsAcrossDraftBankPools": sum(len(pools) > 1 for pools in bank_components.values()),
        "nearDuplicateReview": "pending semantic and editorial review",
        "topics": [],
        "mocks": [],
    }
    queues = {
        "status": "draft-worklist",
        "notes": "Candidate packets remain drafts. Routing uses the seed component graph and does not certify semantic independence.",
        "topics": [], "mocks": [],
    }
    near = candidate_near_duplicates(banks, component)
    report["nearDuplicateCandidates"] = len(near)
    by_bucket = {b["id"]: b for b in manifest["buckets"]}
    for ident, questions in banks.items():
        bucket = by_bucket[ident]
        report["topics"].append({
            "id": ident, "title": bucket["title"], "target": 300,
            "candidateRecords": len(questions), "approved": 0, "gap": 300,
            "localRevisions": sum(q["id"] in edits for q in questions),
            "families": len({q["variantFamilyId"] for q in questions}),
            "components": len({component(q) for q in questions}),
            "distinctTextOptions": len({(
                normalized(q["stem"]), tuple(sorted(normalized(o["text"]) for o in q["options"]))
            ) for q in questions}),
        })
        groups = defaultdict(list)
        for q in questions:
            groups[component(q)].append(q)
        routes = {"practice-review": [], "holdout-review": [], "resolve-overlap": []}
        for group, items in groups.items():
            if group in mock_components or len(bank_components[group]) > 1:
                bucket_name = "resolve-overlap"
            else:
                bucket_name = "holdout-review" if bank_components[group] == {"topic-test-draft"} else "practice-review"
            routes[bucket_name].append({
                "component": group, "itemIds": [q["id"] for q in items],
                "promptCandidate": next((q["id"] for q in items if q["id"] in edits), items[0]["id"]),
            })
        queues["topics"].append({"id": ident, "target": {"practice": 200, "holdout": 100}, "reviewPackets": routes})
    received_mock02 = received_group_recordings()
    for exam in exams:
        proposed_questions = alternate_mock_groups[len(report["mocks"])][0]
        replacement_ids = [q["id"] for q in proposed_questions if q["id"] in staged]
        by_part = Counter(q["part"] for q in proposed_questions if q["id"] in staged)
        part2_recordings = [q["id"] for q in proposed_questions if q["id"] in draft_clips]
        overlapping = [q["id"] for q in proposed_questions if staged_component(q) in shared_staged_groups]
        media = [name for (form, _), assets in listening_assets.items() if form == exam["id"] for name in assets]
        if exam["id"] == "mock-01":
            media.extend(visual_draft_files)
        received = {}
        if exam["id"] == "mock-02":
            local_groups = {asset["stimulusId"] for (form, _), assets in listening_assets.items()
                            if form == exam["id"] for asset in assets.values() if asset["kind"] == "audio"}
            received = {group: name for group, name in received_mock02.items() if group not in local_groups}
        media.sort()
        missing_recordings = sum(s["part"] < 5 for s in exam["stimuli"]) - len(part2_recordings) - sum(
            filename.endswith(".mp3") for filename in media
        ) - len(received)
        blockers = ["independent editorial review pending", "difficulty calibration unavailable",
                    "human media review and publication rights pending"]
        if missing_recordings:
            blockers.append("draft Listening recordings are incomplete")
        if overlapping:
            blockers.append("assessment overlaps remain in the draft graph")
        report["mocks"].append({
            "id": exam["id"], "candidateRecords": len(exam["questions"]), "approved": 0, "ready": False,
            "requiredPhotos": sum(s["kind"] == "photo" for s in exam["stimuli"]),
            "unrecordedListeningGroups": missing_recordings,
            "checksumMatchedDraftParts": part2_recordings,
            "additionalChecksumMatchedDraftMedia": media,
            "deliveryGroupRecordings": received,
            "proposedReplacementIds": replacement_ids,
            "stagedQuestionsByPart": {str(part): by_part[part] for part in range(1, 8)},
            "overlappingItemsAfterProposedChanges": len(overlapping),
            "crossFormComponents": len({
                component(q) for q in exam["questions"] if len(mock_components[component(q)]) > 1
            }),
            "blockers": blockers,
        })
        queues["mocks"].append({
            "id": exam["id"], "stillSharedItemIds": overlapping,
            "stagedQuestionIds": report["mocks"][-1]["proposedReplacementIds"],
        })
    write(AUDIT / "theory-review.json", [
        {"nodeId": node["id"], "parentId": node["parentId"], "code": node["code"], "title": node["title"],
         "blocks": [block["id"] for block in theory_nodes.get(node["id"], [])],
         "revisedBlocks": [block["id"] for block in theory_nodes.get(node["id"], []) if block.get("revisedDraft")],
         "status": "draft" if node["id"] in theory_nodes else "navigation"}
        for node in curriculum["headings"]
    ])
    write(AUDIT / "content.json", report)
    write(AUDIT / "near-duplicates.json", near)
    write(AUDIT / "editorial-worklist.json", queues)
    lines = [
        "# Content audit", "",
        "Release blocked. Seed records retain draft status.", "",
        f"{len(near)} near-duplicate pairs flagged for manual comparison. Compare near-duplicates.json.", "",
        f"{len(edits)} local topic revisions and {staged_count} mock replacements remain drafts. "
        f"{len(draft_clips)} Part 2 clips and {len(visual_draft_files) + sum(len(a) for a in listening_assets.values())} "
        "additional photo, graphic and audio files "
        "match their recorded checksums. See editorial-worklist.json for review routing.", "",
        "| Topic | Draft records | Families | Connected components | Approved | Gap to 300 |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for t in report["topics"]:
        lines.append(f"| {t['id']} | {t['candidateRecords']} | {t['families']} | {t['components']} | 0 | 300 |")
    lines += ["", "| Mock | Seed questions | Photos awaiting approval | Groups without draft recordings | Draft media files | Shared items after staged changes | Ready |",
              "|---|---:|---:|---:|---:|---:|---|"]
    for e in report["mocks"]:
        lines.append(f"| {e['id']} | 200 | {e['requiredPhotos']} | {e['unrecordedListeningGroups']} | "
                     f"{len(e['checksumMatchedDraftParts']) + len(e['additionalChecksumMatchedDraftMedia']) + len(e['deliveryGroupRecordings'])} | "
                     f"{e['overlappingItemsAfterProposedChanges']} | No |")
    (AUDIT / "content.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{report['seedRecords']} drafts. {report['mockPracticeFamilyOverlap']} mock/practice families overlap. "
          f"{report['componentsAcrossMockForms']} connected components span mock forms. "
          "0 approved items, 0 ready mock forms, 0 verified assets.")
    return report, component, mock_components


def compile_preview(seed, report, component, mock_components, revisions):
    manifest, curriculum, blocks, vocab, banks, practice, exams = seed
    by_code = {h["code"]: h["id"] for h in curriculum["headings"] if h["code"]}
    glossary = defaultdict(list)
    for record in vocab:
        glossary[record["sourceNodeId"]].append(record)
    by_node = defaultdict(list)
    for block in lesson_blocks(blocks):
        by_node[block["nodeId"]].append(block)
    guides, assets = load_guides(curriculum["headings"], by_node)
    handoffs = internal_mock_handoffs(CONTENT / "editorial")
    handoff_versions = {form: checksum for form, (_, checksum) in handoffs.items()}
    inputs = [curriculum, blocks, vocab, banks, practice, exams, revisions, guides]
    if handoff_versions:
        inputs.append(handoff_versions)
    version = "authoring-" + digest(inputs)[:16]
    output = Path(".authoring/content")
    release = output / "releases" / version
    for source, url in assets:
        target = output.parent / url
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.is_file() or sha256(target) != sha256(source):
            shutil.copyfile(source, target)
    for node in curriculum["headings"]:
        ident = node["id"]
        node["hasLesson"] = bool(by_node[ident])
        node["assessmentPolicy"] = (
            "learn-only" if not by_node[ident] or str(node["code"]).startswith(("59", "60"))
            else "container" if node["level"] == 1 or str(node["code"]).startswith(("32A.", "32E.", "40E."))
            else "assessment"
        )
        if node["hasLesson"]:
            write(release / f"lessons/{ident}.json", [*by_node[ident], *([guides[ident]] if ident in guides else [])])
        if glossary[ident]:
            write(release / f"vocab/{ident}.json", glossary[ident])
    # Every connected component gets one local preview pool. Borrowing a draft from
    # the other seed split is never counted as formal holdout evidence.
    draft_pools = defaultdict(set)
    for all_questions in banks.values():
        for q in all_questions:
            draft_pools[component(q)].add(q["pool"])
    available = []
    topics = {t["id"]: t for t in report["topics"]}
    for bucket in manifest["buckets"]:
        skill = bucket["id"]
        all_questions = banks[skill]
        selected = []
        seen = set()
        groups = defaultdict(list)
        for q in all_questions:
            groups[q.get("stimulusId") or q["id"]].append(q)
        for group in groups.values():
            families = {q["variantFamilyId"] for q in group}
            if families & seen:
                continue
            seen.update(families)
            selected.extend(group)
        rendered = []
        keys = {}
        stimuli = {}
        for q in selected:
            edit = revisions.get(q["id"], {})
            group = component(q)
            pool = "topic-test" if draft_pools[group] == {"topic-test-draft"} and group not in mock_components else "practice"
            stimulus = practice.get(q.get("stimulusId"))
            if stimulus and q.get("part", 0) >= 5:
                stimuli[stimulus["id"]] = {k: stimulus[k] for k in ("id", "kind", "documents") if k in stimulus}
            question = {
                "id": q["id"], "revision": edit.get("revision", q["revision"]), "type": q["type"],
                "pool": pool, "family": group, "skill": q["primarySkillId"], "status": "draft",
                "nodeIds": [by_code[c] for c in q["sourceCodes"] if c in by_code],
                "stem": q["stem"], "options": [{k: a[k] for k in ("id", "text")} for a in q["options"]],
            }
            for key in ("part", "stimulusId", "sentence", "targetSpan", "chunks"):
                if key in q:
                    question[key] = q[key]
            if "roleTask" in edit:
                question["roleTask"] = edit["roleTask"]
            rationale = {a["id"]: a["reasonVi"] for a in q["options"]}
            rationale.update(edit.get("rationale", {}))
            keys[q["id"]] = {"answerId": edit.get("answerId", q["answerOptionId"]), "rationale": rationale,
                              **q["explanation"], **edit.get("explanation", {})}
            rendered.append(question)
        # Include actual draft counts and availability separately from approved counts.
        counts = Counter(q["pool"] for q in rendered if q.get("part", 5) >= 5)
        available.append({"id": skill, "title": bucket["title"], "kind": bucket["kind"],
                          "nodeIds": bucket["sourceNodeIds"], "approved": 0, "target": 300,
                          "draftPractice": counts["practice"], "draftTest": counts["topic-test"],
                          "families": topics[skill]["families"]})
        write(release / f"questions/{skill}.json", {"questions": rendered, "stimuli": stimuli})
        write(release / f"answers/{skill}.json", keys)
    write(release / "curriculum.json", curriculum["headings"])
    source_exams = {exam["id"]: exam for exam in exams}
    for form, (archive, _) in handoffs.items():
        compile_internal_mock(archive, source_exams[form], by_code, output.parent, release)
    write(output / "manifest.json", {
        "version": version, "status": "draft", "skills": available,
        "mocks": [{"id": e["id"], "number": i, "ready": False, "previewReady": e["id"] in handoffs, "candidateRecords": 200}
                  for i, e in enumerate(exams, 1)],
        "vocabNodes": list(glossary),
    })
    print(f"Private authoring preview: {version}. Answer files are loaded on check or submission.")
    if guides:
        print(f"Draft lesson guides: {len(guides)}. Chapter 40B recordings: {len(assets)}.")


def editorial():
    root = CONTENT / "editorial"
    paths = [root / "question-revisions.json", *sorted((root / "question-revisions").glob("*.json"))]
    revisions = {}
    for path in paths:
        if path.is_file():
            batch = read(path)
            if duplicates := revisions.keys() & batch.keys():
                raise ValueError(f"Draft revision exists twice: {sorted(duplicates)}")
            revisions.update(batch)
    return revisions


def study_mock_files(root, mocks):
    files = set()
    for form in mocks:
        if not form.get("studyPlayable"):
            continue
        ident = form["id"]
        if not re.fullmatch(r"mock-\d{2}", ident) or form["ready"] or form["candidateRecords"] != 200:
            raise ValueError(f"Invalid study mock catalog entry: {ident}")
        base = f"mocks/{ident}"
        exam = read(root / base / "exam.json")
        answers = read(root / base / "answers.json")
        questions = exam["questions"]
        ids = [q["id"] for q in questions]
        if (exam["id"] != ident or ids != [f"{ident}-q{number:03}" for number in range(1, 201)]
                or [q["part"] for q in questions] != [part for part, count in PARTS.items() for _ in range(count)]
                or set(answers) != set(ids)
                or any(q["status"] != "study" or q["type"] != "toeic-mcq"
                       or len(q["options"]) != (3 if q["part"] == 2 else 4)
                       or answers[q["id"]]["answerId"] not in {o["id"] for o in q["options"]} for q in questions)):
            raise ValueError(f"Invalid study mock questions or answers: {ident}")
        for q in questions:
            answer = answers[q["id"]]
            if (any(not answer.get(field, "").strip() for field in
                    ("sentenceTranslationVi", "errorCode", "recognitionTipVi", "contrastVi", "ruleVi", "correctReasonVi"))
                    or any(not answer.get("rationale", {}).get(o["id"], "").strip() for o in q["options"])):
                raise ValueError(f"Incomplete explanation for {q['id']}")
        cues = exam["cues"]
        if ([cue["questionId"] for cue in cues] != ids[:100]
                or any(not 0 <= cue["startMs"] < cue["endMs"] <= exam["listeningMs"] for cue in cues)
                or any(left["endMs"] > right["startMs"] for left, right in zip(cues, cues[1:]))
                or not 2_550_000 <= exam["listeningMs"] <= 2_850_000 or exam["readingMs"] != 4_500_000):
            raise ValueError(f"Invalid study mock timing: {ident}")
        assets = {asset["path"]: asset for asset in exam["assets"]}
        visuals = {s["visual"] for s in exam["stimuli"].values() if "visual" in s}
        expected_visuals = 11 if ident == "mock-01" else 10
        if (len(assets) != len(exam["assets"]) or len(visuals) != expected_visuals
                or exam["audioPath"] == exam["samplePath"] or set(assets) != visuals | {exam["audioPath"], exam["samplePath"]}
                or sum(asset["bytes"] for asset in assets.values()) > 40_000_000
                or any(q["part"] != 5 and q.get("stimulusId") not in exam["stimuli"] for q in questions)):
            raise ValueError(f"Invalid study mock assets: {ident}")
        for path, asset in assets.items():
            expected = "audio/mpeg" if path.endswith(".mp3") else "image/webp" if path.endswith(".webp") else "image/png"
            if not re.fullmatch(rf"study/{base}/media/[a-z0-9-]+\.(mp3|webp|png)", path) or asset["mime"] != expected:
                raise ValueError(f"Invalid study mock media path: {path}")
            name = path.removeprefix("study/")
            media = root / name
            if media.stat().st_size != asset["bytes"] or sha256(media) != asset["sha256"]:
                raise ValueError(f"Invalid study mock media checksum: {path}")
            files.add(name)
        files.update((f"{base}/exam.json", f"{base}/answers.json", "mocks/credits.txt"))
    return files


def study_review_audio(root):
    files = set()
    for part in range(2, 8):
        name = f"review-part-{part}.json"
        pack = read(root / "questions" / name)
        answers = read(root / "answers" / name)
        if {q["id"] for q in pack["questions"]} != answers.keys():
            raise ValueError(f"Invalid review answers for {name}")
        for q in pack["questions"]:
            if (not re.fullmatch(rf"review-p{part}-\d{{3}}", q["id"]) or q["status"] != "study"
                    or q["skill"] != f"part-{part}" or q["part"] != part or q["pool"] != "practice"
                    or not answers[q["id"]]["errorCode"].startswith(f"P{part}_")):
                raise ValueError(f"Invalid review question {q['id']}")
            if part <= 4:
                path = pack["stimuli"][q["stimulusId"]]["audio"]
                if not re.fullmatch(r"study/audio/review/[0-9]{3}\.mp3", path):
                    raise ValueError(f"Invalid review clip {path}")
                files.add(path.removeprefix("study/"))
    return files


def audit_dist():
    dist = Path("dist")
    if not (dist / "index.html").is_file():
        raise ValueError("dist/index.html missing. Build the release target first.")
    files = [p for p in dist.rglob("*") if p.is_file()]
    budget = 750_000_000
    sizes = {"audio": 0, "images": 0, "other": 0}
    for path in files:
        suffix = path.suffix.lower()
        group = "audio" if suffix in {".mp3", ".wav", ".ogg"} else (
            "images" if suffix in {".jpg", ".jpeg", ".png", ".webp", ".svg", ".avif"} else "other")
        sizes[group] += path.stat().st_size
    bytes_total = sum(sizes.values())
    print("Pages bytes:", sizes, "remaining:", budget - bytes_total)
    if bytes_total > budget:
        raise ValueError(f"Pages build exceeds the 750 MB budget: {bytes_total} bytes")
    base = os.environ.get("SITE_BASE_PATH", "/").rstrip("/") + "/"
    site = os.environ.get("SITE_URL", "https://tronkishere.github.io/TOEIC-Mastery").rstrip("/") + "/"
    links, canonical = set(), set()
    for page in (p for p in files if p.name == "index.html"):
        html = page.read_text(encoding="utf-8")
        links.update(re.findall(r'(?:src|href)="([^"]+)"', html))
        canonical.update(re.findall(r'<link rel="canonical" href="([^"]+)"', html))
    sitemap = {entry.text for entry in ET.parse(dist / "sitemap.xml").findall(".//{*}loc")}
    if not sitemap or sitemap != canonical:
        raise ValueError("Sitemap does not match exported canonical pages.")
    for url in links:
        if url.startswith("#"):
            continue
        if url in canonical:
            if not url.startswith(site):
                raise ValueError(f"Unexpected canonical URL: {url}")
            url = base + url.removeprefix(site)
        path = unquote(urlsplit(url).path)
        asset = dist / path.removeprefix(base)
        if asset.is_dir():
            asset /= "index.html"
        if not url.startswith(base) or ".." in asset.parts or not asset.is_file():
            raise ValueError(f"Broken build asset path: {url}")
    receipt_path = AUDIT / "release-receipt.json"
    receipt = read(receipt_path) if receipt_path.exists() else {}
    study_root = dist / "study"
    if study_root.exists():
        study_manifest = read(study_root / "manifest.json")
        mock_files = study_mock_files(study_root, study_manifest["mocks"])
        study_files = {path.relative_to(study_root).as_posix(): sha256(path)
                       for path in files if path.is_relative_to(study_root) and path != study_root / "files.json"}
        expected_study = read(study_root / "files.json")
        exercise_media = study_review_audio(study_root)
        for skill in study_manifest["skills"]:
            skill_id = skill["id"]
            question_path = f"questions/{skill_id}.json"
            if question_path not in study_files:
                raise ValueError(f"Missing study question pack: {skill_id}")
            question_pack = read(study_root / question_path)
            if skill_id in study_manifest.get("topicIds", []) or skill_id in ("structure-lab", "structure-patterns", "part-1-scenes"):
                answers = read(study_root / f"answers/{skill_id}.json")
                ids = {q["id"] for q in question_pack["questions"]}
                fields = ("sentenceTranslationVi", "errorCode", "recognitionTipVi", "contrastVi")
                pools = [q["pool"] for q in question_pack["questions"]]
                practice, test = (7, 3) if skill_id == "structure-patterns" else (200, 100)
                if (len(ids) != practice + test or ids != answers.keys() or len(pools) != practice + test
                        or pools.count("practice") != practice or pools.count("topic-test") != test or
                        any(not a.get(field, "").strip() for a in answers.values() for field in fields)):
                    raise ValueError(f"Incomplete study explanations: {skill_id}")
            if skill_id == "part-1-scenes":
                exercise_media.add(f"photos/{skill_id}/credits.txt")
                exercise_media.update(f"audio/{skill_id}/{i:03d}.mp3" for i in range(1, 301))
                for q in question_pack["questions"]:
                    scene = question_pack["stimuli"][q["stimulusId"]]
                    num = q["id"].removeprefix(f"{skill_id}-")
                    photo = f"photos/{skill_id}/{num}.jpg"
                    if (not re.fullmatch(r"[0-9]{3}", num) or scene.get("visual") != f"study/{photo}"
                            or scene.get("audio") != f"study/audio/{skill_id}/{int(num) + 500}.mp3"
                            or scene.get("objects") or q["part"] != 1):
                        raise ValueError(f"Invalid independent photograph: {q['id']}")
                    exercise_media.add(photo)
            for stimulus in question_pack["stimuli"].values():
                audio = stimulus.get("audio")
                if not audio:
                    continue
                if not re.fullmatch(rf"study/audio/(?:h[0-9]+|{re.escape(skill_id)}/[0-9]+)\.mp3", audio):
                    raise ValueError(f"Invalid exercise audio path: {audio}")
                exercise_media.add(audio.removeprefix("study/"))
        pronunciation = {name for name in study_files if re.fullmatch(r"audio/vocab/[0-9a-f]{20}\.mp3", name)}
        if not (mock_files | exercise_media) <= study_files.keys() or not isinstance(expected_study, dict) or study_files != expected_study or any(
                not re.fullmatch(r"(manifest|curriculum|vocab-index|lessons/part-[1-5]|(?:questions|answers|vocab)/[a-z0-9-]+)\.json"
                                 r"|audio/h[0-9]+\.mp3", name)
                for name in study_files.keys() - mock_files - exercise_media - pronunciation):
            raise ValueError("Unexpected file or checksum mismatch in the web study material.")
        if "vocabCount" in study_manifest:
            vocab_nodes = study_manifest["vocabNodes"]
            vocab_paths = {f"vocab/{node}.json" for node in vocab_nodes}
            actual_vocab_paths = {name for name in study_files if name.startswith("vocab/")}
            curriculum_nodes = {node["id"] for node in read(study_root / "curriculum.json")}
            if (actual_vocab_paths != vocab_paths or len(vocab_paths) != len(vocab_nodes)
                    or not set(vocab_nodes) <= curriculum_nodes):
                raise ValueError("Study vocabulary topic files do not match the catalog.")
            decks = {node: read(study_root / f"vocab/{node}.json") for node in vocab_nodes}
            if read(study_root / "vocab-index.json") != {node: [c["id"] for c in deck] for node, deck in decks.items()}:
                raise ValueError("Vocabulary progress index does not match the study cards.")
            cards = [card for deck in decks.values() for card in deck]
            if ({card.get("audio") for card in cards} != {"study/" + p for p in pronunciation}
                    or any(not all(card.get(k, "").strip() for k in ("example", "ipa", "spokenText", "partOfSpeech"))
                           for card in cards)):
                raise ValueError("Missing or unreferenced pronunciation clips or incomplete vocabulary cards.")
            if (len({card["id"] for card in cards}) != len(cards) or len(cards) != study_manifest["vocabCount"]
                    or any(not card["term"].strip() or not card["meaningVi"].strip()
                           or card["sourceNodeId"] not in curriculum_nodes for card in cards)):
                raise ValueError("Study vocabulary count, card IDs or source references do not match.")
        if (study_manifest["status"] != "study" or any(skill["approved"] for skill in study_manifest["skills"])
                or any(item["ready"] for item in study_manifest["mocks"])):
            raise ValueError("The web study manifest cannot certify assessment readiness.")
    checked = set()
    for path in files:
        if path.suffix in {".docx", ".jsonl", ".md", ".map"} or "authoring-" in str(path) or "backup" in path.name:
            raise ValueError(f"Unexpected release artifact: {path}")
        if path.suffix == ".json" and re.search(r'"status"\s*:\s*"draft', path.read_text(encoding="utf-8")):
            raise ValueError(f"Draft included in distribution: {path}")
        relative = path.relative_to(dist)
        if relative.parts[0] in {"content", "media"}:
            name = relative.as_posix()
            if receipt.get(name) != sha256(path):
                raise ValueError(f"Unverified release asset: {name}")
            checked.add(name)
    if os.environ.get("NEXT_PUBLIC_REQUIRE_RELEASE") == "true" and (not receipt or checked != receipt.keys()):
        raise ValueError("The Pages build is missing one or more approved release files.")
    print(f"Distribution paths and budget verified: {len(files)} files, {bytes_total} bytes.")


def main(action):
    if action == "dist":
        audit_dist()
        return 0
    if action in {"validate", "import", "publish"}:
        subprocess.run([sys.executable, "-X", "utf8", "tools/verify_seed.py"], check=True)
    manifest, curriculum, blocks, vocab, banks, practice, exams = load_seed()
    if action in {"validate", "import", "publish"}:
        verify_curriculum(curriculum, blocks)
    edits = editorial()
    lesson_edits = CONTENT / "editorial/lesson-revisions.json"
    revised_blocks = stage_lesson_revisions(curriculum, blocks, read(lesson_edits) if lesson_edits.is_file() else {})
    authored = (manifest, curriculum, revised_blocks, vocab, stage_topic_revisions(banks, edits), practice, exams)
    report, component, mock_components = audit(authored, edits)
    if action == "import":
        compile_preview(authored, report, component, mock_components, edits)
    if action in {"audit", "split", "media-check", "publish"}:
        staged = CONTENT / "release"
        if (staged / "manifest.json").is_file():
            expected_nodes = [(n["id"], n["parentId"], n["title"], n["level"], n["code"], n["ordinal"])
                              for n in curriculum["headings"]]
            verify_release(staged, banks.keys(), expected_nodes, publish=action == "publish")
            return 0
        print(f"{action} blocked. See {AUDIT / 'content.md'} for the per-topic and per-form gaps.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["import", "validate", "audit", "split", "media-check", "publish", "dist"])
    try:
        sys.exit(main(parser.parse_args().action))
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as error:
        sys.exit(f"Content check failed: {error}")
