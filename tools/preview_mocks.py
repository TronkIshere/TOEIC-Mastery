"""Render frozen internal handoffs into the local authoring build."""

import hashlib
import json
import re
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

from verify_release import sha256


def internal_mock_handoffs(editorial):
    handoffs = {}
    for path in sorted((editorial / "incoming").glob("*/internal-handoff.json")):
        receipt = json.loads(path.read_text(encoding="utf-8"))
        if receipt.get("internalHandoff") != "closed" or receipt.get("publicationStatus") != "draft":
            continue
        name = receipt["archive"]["path"]
        if not re.fullmatch(r"[A-Za-z0-9-]+\.zip", name):
            raise ValueError(f"Invalid internal mock archive name in {path}")
        archive = path.with_name(name)
        checksum = receipt["archive"]["sha256"]
        if sha256(archive) != checksum:
            raise ValueError(f"Internal mock archive checksum does not match {path}")
        for form in receipt["mocks"]:
            if not re.fullmatch(r"mock-(0[1-9]|1[0-9]|20)", form) or form in handoffs:
                raise ValueError(f"Invalid or duplicate internal mock: {form}")
            handoffs[form] = (archive, checksum)
    return handoffs


def compile_internal_mock(archive, seed, by_code, public_dir, release):
    form_id = seed["id"]
    version = release.name
    media_root = f"media/authoring-mocks/{version}/{form_id}"
    assets = {}
    with ZipFile(archive) as bundle:
        def data(name):
            return json.loads(bundle.read(f"{form_id}/{name}"))

        def media(relative):
            name = PurePosixPath(relative).name
            if not re.fullmatch(r"[a-z0-9-]+\.(mp3|png)", name):
                raise ValueError(f"Invalid media filename for {form_id}: {relative}")
            path = f"{media_root}/{name}"
            if path in assets:
                raise ValueError(f"Duplicate internal mock media: {path}")
            payload = bundle.read(f"{form_id}/{relative}")
            checksum = hashlib.sha256(payload).hexdigest()
            assets[path] = {"path": path, "bytes": len(payload), "sha256": checksum,
                            "mime": "audio/mpeg" if name.endswith(".mp3") else "image/png"}
            target = public_dir / path
            if not target.is_file() or sha256(target) != checksum:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            return path

        draft = data("form.json")
        answers = data("answers.json")
        listening = data("audio/listening-review.json")
        if (draft["id"], draft["status"], draft["ready"]) != (form_id, "draft", False):
            raise ValueError(f"Invalid internal mock status: {form_id}")
        originals = {q["id"]: q for q in seed["questions"]}
        if [q["id"] for q in draft["questions"]] != list(originals) or set(answers) != originals.keys():
            raise ValueError(f"Internal mock IDs do not match {form_id}")

        stimuli = {}
        for ident, stimulus in draft["stimuli"].items():
            rendered = {"id": ident, "kind": "mock"}
            if "documents" in stimulus:
                rendered["documents"] = stimulus["documents"]
            if "visualPath" in stimulus:
                rendered["visual"] = media(stimulus["visualPath"])
            if "graphic" in stimulus:
                rendered["visualTable"] = stimulus["graphic"]
                rendered["visualDescription"] = stimulus["graphic"]["alt"]
            stimuli[ident] = rendered

        questions = []
        keys = {}
        for item in draft["questions"]:
            ident = item["id"]
            stimulus_id = item.get("stimulusId")
            if item["part"] != 5 and stimulus_id not in stimuli:
                raise ValueError(f"Missing internal mock stimulus: {ident}")
            question = {"id": ident, "status": "draft", "revision": 2, "skill": originals[ident]["primarySkillId"],
                        "family": f"editorial-{stimulus_id or ident}", "pool": "topic-test", "type": "toeic-mcq",
                        "nodeIds": [by_code[code] for code in item["sourceCodes"] if code in by_code],
                        "part": item["part"], "stem": item["stem"],
                        "options": [{"id": key, "text": text} for key, text in item["options"].items()]}
            if stimulus_id:
                question["stimulusId"] = stimulus_id
            questions.append(question)
            answer = answers[ident]
            key = answer["answerId"]
            if key not in item["options"] or set(answer["rationale"]) != item["options"].keys():
                raise ValueError(f"Invalid internal mock answer: {ident}")
            evidence = answer["evidence"]
            keys[ident] = {"answerId": key, "rationale": answer["rationale"],
                           "correctReasonVi": answer["rationale"][key], "ruleVi": "Đối chiếu với dẫn chứng của câu.",
                           "recognitionTipVi": "Xem giải thích từng lựa chọn.", "sentenceTranslationVi": answer["translationVi"],
                           "evidence": " / ".join(evidence) if isinstance(evidence, list) else evidence if isinstance(evidence, str) else ""}
            if isinstance(evidence, dict):
                keys[ident]["documentEvidence"] = evidence
            transcript = draft["stimuli"].get(stimulus_id, {}).get("transcript", [])
            if transcript:
                keys[ident]["transcript"] = [{"speaker": str(i), "text": line} for i, line in enumerate(transcript, 1)]

        starts = {group["questionIds"][0]: group["startMs"] for group in listening["groups"]}
        windows = [cue for cue in listening["cues"] if cue["kind"] == "answer-window"]
        if [cue["questionIds"] for cue in windows] != [[q["id"]] for q in questions[:100]]:
            raise ValueError(f"Internal mock Listening windows do not match {form_id}")
        cues = []
        end = 0
        for window in windows:
            ident, = window["questionIds"]
            start = starts.get(ident, end)
            end = window["endMs"]
            cues.append({"questionId": ident, "startMs": start, "endMs": end})

        audio = media(draft["audioPath"])
        sample = media("audio/sample.mp3")
        if assets[audio]["sha256"] != listening["sha256"]:
            raise ValueError(f"Internal mock Listening checksum does not match {form_id}")
        if sum(asset["bytes"] for asset in assets.values()) > 40_000_000:
            raise ValueError(f"Internal mock assets exceed the web preflight limit: {form_id}")

    target = release / "mocks" / form_id
    target.mkdir(parents=True, exist_ok=True)
    exam = {"id": form_id, "listeningMs": listening["durationMs"], "readingMs": 4_500_000,
            "questions": questions, "stimuli": stimuli, "assets": list(assets.values()),
            "audioPath": audio, "samplePath": sample, "cues": cues}
    for name, payload in (("exam.json", exam), ("answers.json", keys)):
        (target / name).write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8")
