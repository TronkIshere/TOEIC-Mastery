"""Verify and import the private Mock 02 authoring handoff."""

import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path, PurePosixPath

from editorial_part2 import EDITORIAL, ROOT, hash_file, read, require
from editorial_talks import load_groups
from editorial_visuals import check_png
from verify_release import LISTENING_MAX_MS, LISTENING_MIN_MS


def contained_file(root, name):
    relative = PurePosixPath(name)
    path = root / relative
    require(not relative.is_absolute() and ".." not in relative.parts and "\\" not in name and ":" not in name
            and path.is_file() and path.resolve().is_relative_to(root.resolve()), f"Invalid delivery path: {name}")
    return path


def audio_duration(path, ffmpeg):
    result = subprocess.run([ffmpeg, "-hide_banner", "-v", "error", "-nostats", "-progress", "pipe:1",
                             "-i", str(path), "-map", "0:a:0", "-f", "null", "-"],
                            capture_output=True, text=True, check=True, timeout=60)
    times = re.findall(r"^out_time_us=(\d+)$", result.stdout, re.MULTILINE)
    require(times, f"No decoded audio in {path.name}")
    return int(times[-1]) / 1000


def received_group_recordings():
    archive = EDITORIAL / "incoming/batch-01-mock-02"
    ledger = archive / "audio/audio-manifest.jsonl"
    if not ledger.is_file() or not (archive / "import-paths.json").is_file():
        return {}
    paths = read(archive / "import-paths.json")
    recording_root = EDITORIAL / "media/mock-02/received/groups"
    recordings = {}
    for line in ledger.read_text(encoding="utf-8").splitlines():
        entry = json.loads(line)
        if not entry.get("path", "").startswith("audio/mock-02/groups/"):
            continue
        file = contained_file(ROOT, paths[entry["path"]])
        require(file.resolve().is_relative_to(recording_root.resolve())
                and hash_file(file) == entry["sha256"], f"Received recording changed: {file.name}")
        recordings[entry["groupId"]] = file.name
    return recordings


def import_delivery(root, ffmpeg, rationale_edits):
    manifest = read(root / "manifest.json")
    require(manifest["batchId"] == "batch-01-mock-02" and manifest["scope"] == "mocks", "Unexpected delivery batch")
    checksums = {}
    for entry in manifest["files"]:
        name = entry["path"]
        file = contained_file(root, name)
        require(name not in checksums and file.stat().st_size == entry["bytes"]
                and hash_file(file) == entry["sha256"], f"Duplicate or damaged delivery file: {name}")
        checksums[name] = entry["sha256"]
    for name, expected in {(ref["repoPath"], ref["sha256"]) for ref in manifest["reusedFiles"]}:
        require(name.startswith("content/editorial/") and hash_file(contained_file(ROOT, name)) == expected,
                f"Reused file changed since delivery: {name}")

    native = {}
    copies = {}
    writes = {}
    edited = set()
    media = EDITORIAL / "media/mock-02"
    for part, count in ((1, 6), (3, 13)):
        name = f"part-{part}-replacements.json"
        bank = root / "mocks/mock-02" / name
        require(bank.relative_to(root).as_posix() in checksums, f"Missing adapter checksum: {name}")
        batch = read(bank)
        for group in batch["groups"]:
            for question in group["questions"]:
                ident = question["id"]
                native[ident] = dict(question)
                if ident in rationale_edits:
                    edited.add(ident)
                    edit = rationale_edits[ident]
                    require(edit["original"] == question["reasonsVi"] and set(edit["revised"]) == set(question["options"]),
                            f"Rationale correction no longer matches {ident}")
                    question["reasonsVi"] = edit["revised"]
        groups = load_groups(part, "mock-02", batch=batch)
        require(len(groups) == count, f"Missing groups in part {part}")
        writes[EDITORIAL / f"mock-02-{name}"] = (json.dumps(batch, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        for group in groups:
            ident = group["originStimulusId"]
            if part == 1 or group.get("graphic"):
                image = root / ("photos" if part == 1 else "graphics/mock-02") / f"{ident}.png"
                check_png(image, ffmpeg)
                copies[media / f"part-{part}" / image.name] = image
    require(edited == set(rationale_edits), "Rationale corrections must refer to imported questions")
    for name in ("mock-part-2-replacements", "mock-02-part-2-completion", *(f"mock-02-part-{p}-replacements" for p in (4, 5, 6, 7))):
        bank = read(EDITORIAL / f"{name}.json")
        items = bank.get("items") or [item for group in bank["groups"] for item in group.get("questions", group.get("items", []))]
        native.update((item["id"], item) for item in items if item["id"].startswith("mock-02-"))
    seed = read(ROOT / "content/exams/mock-02.json")["questions"]
    form = read(root / "mocks/mock-02/form.json")
    answers = read(root / "mocks/mock-02/answers.json")
    require(form["status"] == "draft" and form["ready"] is False
            and [(q["id"], q["part"], q.get("stimulusId")) for q in form["questions"]]
            == [(q["id"], q["part"], q.get("stimulusId")) for q in seed]
            and set(answers) == set(native) == {q["id"] for q in seed}, "Form must match the 200 original positions")
    for q in form["questions"]:
        item, answer = native[q["id"]], answers[q["id"]]
        require(q["status"] == answer["status"] == "draft"
                and {choice["id"]: choice["text"] for choice in q["options"]} == item["options"]
                and answer["answerId"] == item["answer"] and answer["rationale"] == item["reasonsVi"],
                f"Options or key changed for {q['id']}")

    received = media / "received"
    timeline = read(root / "audio/mock-02/cues.json")
    require(timeline["examId"] == "mock-02" and timeline["status"] == "draft" and timeline["ready"] is False
            and LISTENING_MIN_MS <= timeline["durationMs"] <= LISTENING_MAX_MS, "Invalid listening timeline")
    require([ident for cue in timeline["cues"] if cue["kind"] == "answer-window" for ident in cue["questionIds"]]
            == [q["id"] for q in seed[:100]], "Answer-window order differs from original Listening")
    ids = {q["stimulusId"] for q in seed[:100]}
    require(len(timeline["groups"]) == len(ids) == 54
            and {group["groupId"] for group in timeline["groups"]} == ids, "Missing listening groups")
    end = 0
    for cue in timeline["cues"]:
        require(end <= cue["startMs"] < cue["endMs"] <= timeline["durationMs"], f"Invalid cue: {cue['id']}")
        end = cue["endMs"]
    require(timeline["audioSha256"] == checksums["audio/mock-02/listening.mp3"], "Timeline references different audio")
    for line in (root / "audio/audio-manifest.jsonl").read_text(encoding="utf-8").splitlines():
        entry = json.loads(line)
        if not entry.get("path"):
            continue
        name = entry["path"]
        require(checksums.get(name) == entry["sha256"] and name.startswith("audio/mock-02/"),
                f"Audio manifest differs from delivery: {name}")
        require(abs(audio_duration(root / name, ffmpeg) - entry["durationMs"]) <= 150,
                f"Audio duration differs from delivery: {name}")
        copies[received / Path(name).relative_to("audio/mock-02")] = root / name
    require(sum(path.suffix == ".mp3" for path in copies) == 21, "Incomplete mix of audio assets")

    archive = EDITORIAL / "incoming" / manifest["batchId"]
    for name in ("cues.json", "transcript.jsonl"):
        copies[received / name] = root / f"audio/mock-02/{name}"
    copied_sources = set(copies.values())
    for name in checksums:
        if root / name not in copied_sources:
            copies[archive / name] = root / name
    copies[archive / "manifest.json"] = root / "manifest.json"
    if edited:
        writes[archive / "local-rationale-edits.json"] = (json.dumps(rationale_edits, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    for target, source in copies.items():
        require(source == root / "manifest.json" or source.relative_to(root).as_posix() in checksums,
                f"Source is missing from the delivery manifest: {source.name}")
        require(target.resolve().is_relative_to(EDITORIAL.resolve()), f"Unsafe target: {target.name}")
        require(not target.exists() or hash_file(target) == hash_file(source), f"Local file differs: {target.relative_to(ROOT)}")
    for target, data in writes.items():
        require(target.resolve().is_relative_to(EDITORIAL.resolve())
                and (not target.exists() or target.read_bytes() == data), f"Local file differs: {target.relative_to(ROOT)}")
    for target, source in copies.items():
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
    for target, data in writes.items():
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    receipt = {source.relative_to(root).as_posix(): target.relative_to(ROOT).as_posix()
               for target, source in copies.items()}
    require(set(receipt) == {*checksums, "manifest.json"}
            and all(hash_file(ROOT / receipt[name]) == checksum for name, checksum in checksums.items()),
            "Installed delivery differs from verified source")
    (archive / "import-paths.json").write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Mock 02 private draft: {len(seed)} questions, 19 new group recordings, 8 images, "
          f"{timeline['durationMs']} ms assembled Listening. Human listening and rights review remain pending.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--rationale-edits", type=Path)
    args = parser.parse_args()
    try:
        import_delivery(args.folder.resolve(), args.ffmpeg, read(args.rationale_edits) if args.rationale_edits else {})
    except (KeyError, OSError, ValueError, subprocess.SubprocessError) as error:
        raise SystemExit(f"Delivery import failed: {error}") from None
