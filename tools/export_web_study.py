"""Export the public lesson material. Assessment pools and source documents stay private."""

import shutil
from collections import defaultdict
from pathlib import Path

from content_pipeline import lesson_blocks, read, rows, stage_lesson_revisions, study_mock_files, write
from export_study_exercises import export_study_exercises, export_study_vocabulary
from lesson_guides import load_guides
from study_lab import export_extra
from mock_explanations import export_mock_guides, export_review_bank
from verify_release import require, sha256


def main():
    content = Path("content")
    root = Path("public/study")
    curriculum = read(content / "source/curriculum.json")
    original = rows(content / "source/blocks.jsonl")
    revisions = read(content / "editorial/lesson-revisions.json")
    edited = stage_lesson_revisions(curriculum, original, revisions)
    by_node = defaultdict(list)
    for block in lesson_blocks(edited):
        by_node[block["nodeId"]].append(block)
    guides, audio = load_guides(curriculum["headings"], by_node)
    require(len(guides) == len(by_node) and len(audio) == 5, "The web study material is incomplete")

    audio_paths = {}
    for path, original_url in audio:
        destination = root / "audio" / path.name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, destination)
        audio_paths[original_url] = destination.relative_to(root.parent).as_posix()

    packs = defaultdict(dict)
    nodes = []
    part = 0
    for item in curriculum["headings"]:
        node_id = item["id"]
        if item["parentId"] is None:
            part += 1
        group = f"part-{part}"
        node = {k: item[k] for k in ("id", "code", "title", "parentId", "level", "ordinal")}
        node.update(assessmentPolicy="learn-only", hasLesson=node_id in guides, studyGroup=group)
        nodes.append(node)
        if node_id not in guides:
            continue
        study = []
        for block in by_node[node_id]:
            block_id = block["id"]
            if block["kind"] == "paragraph" and block_id in revisions:
                study.append({"id": block_id, "kind": "paragraph", "text": block["text"]})
            if block["kind"] == "table" and (node["code"] or "").startswith("32A."):
                # Use word forms only. Notes in the final column are supplemental text written for this app.
                notes = {c["row"]: c["text"] for c in revisions.get(block_id, {}).get("cells", []) if c["column"] == 4}
                word_rows = [[*row[:4], notes.get(index, "—")] for index, row in enumerate(block["rows"][1:], 1)]
                study.append({"id": block_id, "kind": "table", "rows": [
                    ["Động từ", "Danh từ", "Tính từ", "Trạng từ", "Ghi chú"], *word_rows,
                ]})
        guide = guides[node_id].copy()
        anchor = study[0]["id"] if study else "lesson-examples"
        guide.update(status="study", sourceBlockId=anchor, ruleId=f"rule-{anchor}")
        if "audio" in guide:
            guide["audio"] = {**guide["audio"], "path": audio_paths[guide["audio"]["path"]]}
        packs[group][node_id] = [*study, guide]

    report = read(Path(".content-audit/content.json"))
    previous_manifest = root / "manifest.json"
    prior_mocks = read(previous_manifest)["mocks"] if previous_manifest.is_file() else []
    playable = {form["id"] for form in prior_mocks if form.get("studyPlayable")}
    mocks = [
        {"id": form["id"], "number": number, "ready": False, "candidateRecords": form["candidateRecords"]}
        for number, form in enumerate(report["mocks"], 1)
        if form["id"] in playable
        or (sum(form["stagedQuestionsByPart"].values()) == 200 and form["unrecordedListeningGroups"] == 0)
    ]
    for form in mocks:
        if form["id"] in playable:
            form["studyPlayable"] = True
    vocab, vocab_count, vocab_files = export_study_vocabulary(root, curriculum, original)
    skills, exercise_files = export_study_exercises(root, nodes, vocab)
    exercise_files.extend(export_extra(root, skills))
    exercise_files.extend(path.relative_to(root).as_posix() for path in (root / 'answers').glob('archive-mock-*.json'))
    export_mock_guides(root, mocks)
    exercise_files.extend(export_review_bank(root, mocks))
    topic_ids = [bucket["id"] for bucket in read(content / "manifest.json")["buckets"]]
    write(root / "manifest.json", {"version": "study-v1", "status": "study", "skills": skills,
                                  "topicIds": topic_ids,
                                  "vocabNodes": vocab, "vocabCount": vocab_count, "mocks": mocks})
    write(root / "curriculum.json", nodes)
    for group, lessons in packs.items():
        write(root / f"lessons/{group}.json", lessons)
    exported = ["manifest.json", "curriculum.json", *exercise_files, *vocab_files, *(f"lessons/{group}.json" for group in packs),
                *(Path(path).relative_to("study").as_posix() for path in audio_paths.values()), *study_mock_files(root, mocks)]
    write(root / "files.json", {name: sha256(root / name) for name in sorted(exported)})
    print(f"Web study: {len(guides)} lessons, {vocab_count} vocabulary cards, {len(audio_paths)} audio clips, {len(mocks)} mock progress records.")


if __name__ == "__main__":
    main()
