"""Check original Mock 01 photo and graphic drafts and their review recordings."""

import argparse
import hashlib
import json
import re
import struct
import subprocess
import sys
from importlib.metadata import version

from editorial_part2 import (
    CACHE, EDITORIAL, MODEL_SHA, ROOT, VOICE_SOURCE, hash_file, load_voice, read, require,
    synthesize_mp3, text_key, verify_audio_signal,
)

BANK = EDITORIAL / "mock-01-visual-replacements.json"
MEDIA = EDITORIAL / "media/mock-01"
CHOICES = ("A", "B", "C", "D")
VOICES = {"narrator": 2, "courier": 15, "coordinator": 10}


def load_visual_replacements():
    data = read(BANK)
    exam = read(ROOT / "content/exams/mock-01.json")
    by_id = {q["id"]: q for q in exam["questions"]}
    valid_codes = {n["code"] for n in read(ROOT / "content/source/curriculum.json")["headings"]}
    require(data["status"] == "draft" and data["exam"] == "mock-01" and data["revision"] == 2
            and [group["part"] for group in data["groups"]] == [1, 3], "Unexpected visual draft batch")
    for group in data["groups"]:
        require(re.fullmatch(r"[a-z0-9-]+\.png", group["visual"]) and set(group["sourceCodes"]) <= valid_codes,
                "Visual or chapter reference is invalid")
        que = group["questions"]
        require([q["id"] for q in que] == (["mock-01-q001"] if group["part"] == 1
                else ["mock-01-q032", "mock-01-q033", "mock-01-q034"]), "Visual draft changed the original item slots")
        require(all(q["id"] in by_id and by_id[q["id"]]["stimulusId"] == group["originStimulusId"]
                    and by_id[q["id"]]["part"] == group["part"] for q in que), "Invalid seed group mapping")
        for q in que:
            require(set(q["options"]) == set(q["reasonsVi"]) == set(CHOICES) and q["answer"] in CHOICES
                    and len({text_key(o) for o in q["options"].values()}) == len(CHOICES)
                    and len({text_key(r) for r in q["reasonsVi"].values()}) == len(CHOICES)
                    and all(q[field].strip() for field in ("prompt", "translationVi", "evidence")),
                    f"Missing rationale or option in {q['id']}")
        if group["part"] == 3:
            question = que[1]
            rows = group["table"]["rows"]
            require([row[0] for row in rows] == [question["options"][key] for key in CHOICES],
                    "Graphic choices must match the time slots")
            after_return = [time for time, available in rows if time != "10:00 A.M." and int(available) >= 2]
            require(question["options"][question["answer"]] == after_return[0], "Graphic key disagrees with the schedule")
    return data


def audio_script(group):
    lines = []
    for line in group["dialogue"]:
        lines.append(("dialogue", None, line["text"], line["text"], VOICES[line["speaker"]], 500))
    if group["part"] == 1:
        options = group["questions"][0]["options"]
        lines.extend(("response", choice, options[choice], f"{choice}. {options[choice]}", VOICES["narrator"], 500)
                     for choice in CHOICES)
        lines.append(("answer-window", None, "", "", None, 5000))
    else:
        spoken_numbers = ("thirty-two", "thirty-three", "thirty-four")
        for number, question in zip(spoken_numbers, group["questions"], strict=True):
            lines.append(("question", None, question["prompt"], f"Number {number}. {question['prompt']}", VOICES["narrator"], 0))
            lines.append(("answer-window", None, "", "", None, 6000))
    return lines


def asset_entry(group, kind, path):
    return {
        "part": group["part"], "status": "draft", "kind": kind, "filename": path.name,
        "bytes": path.stat().st_size, "sha256": hash_file(path),
    }


def check_png(path, ffmpeg):
    with path.open("rb") as stream:
        header = stream.read(24)
    require(len(header) == 24 and header[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", f"Invalid PNG header: {path.name}")
    width, height = struct.unpack(">II", header[16:24])
    require(width >= 500 and height >= 300, f"Visual resolution too low: {path.name}")
    subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-frames:v", "1", "-f", "null", "-"],
                   check=True, capture_output=True)
    return {"width": width, "height": height}


def script_digest(group):
    return hashlib.sha256(json.dumps(audio_script(group), ensure_ascii=False).encode("utf-8")).hexdigest()


def matching_visual_drafts(data):
    path = MEDIA / "manifest.json"
    if not path.is_file():
        return set()
    manifest = read(path)
    require(manifest["status"] == "draft" and manifest["revision"] == data["revision"], "Incorrect visual draft status")
    assets = {(asset["part"], asset["kind"]): asset for asset in manifest["assets"]}
    require(len(assets) == len(manifest["assets"]) == 4, "Unexpected visual draft manifest")
    for group in data["groups"]:
        for kind, filename in (("visual", group["visual"]), ("audio", f"part-{group['part']}.mp3")):
            entry = assets[(group["part"], kind)]
            local = asset_entry(group, kind, MEDIA / filename)
            require(all(entry[key] == value for key, value in local.items()), f"Visual draft asset mismatch: {filename}")
            if kind == "audio":
                require(entry["scriptSha256"] == script_digest(group), f"Visual draft script has changed: {filename}")
    return {asset["filename"] for asset in assets.values()}


def render(data, ffmpeg):
    voice = load_voice()
    assets = []
    for group in data["groups"]:
        visual = MEDIA / group["visual"]
        audio = MEDIA / f"part-{group['part']}.mp3"
        dimensions = check_png(visual, ffmpeg)
        cues = synthesize_mp3(voice, ffmpeg, audio, audio_script(group))
        assets.append({**asset_entry(group, "visual", visual), **dimensions})
        assets.append({
            **asset_entry(group, "audio", audio), "durationMs": cues[-1]["endMs"],
            "cues": cues, "scriptSha256": script_digest(group),
        })
    manifest = {
        "exam": data["exam"], "revision": data["revision"], "status": "draft",
        "editorialListenThrough": "pending", "rightsApproval": "pending",
        "audioVoice": VOICE_SOURCE, "audioModelSha256": MODEL_SHA,
        "audioEngine": f"Piper {version('piper-tts')}", "assets": assets,
    }
    (MEDIA / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def verify(data, ffmpeg):
    matching_visual_drafts(data)
    manifest = read(MEDIA / "manifest.json")
    require(manifest["status"] == "draft" and manifest["revision"] == data["revision"] and manifest["exam"] == data["exam"]
            and manifest["rightsApproval"] == "pending" and manifest["editorialListenThrough"] == "pending"
            and manifest["audioModelSha256"] == MODEL_SHA, "Visual manifest provenance or status does not match")
    assets = {(asset["part"], asset["kind"]): asset for asset in manifest["assets"]}
    require(len(assets) == len(manifest["assets"]) == 4, "One visual and one recording per group are required")
    for group in data["groups"]:
        image = MEDIA / group["visual"]
        audio = MEDIA / f"part-{group['part']}.mp3"
        visual_entry = {**asset_entry(group, "visual", image), **check_png(image, ffmpeg)}
        require(assets[(group["part"], "visual")] == visual_entry, f"Visual provenance mismatch for {image.name}")
        entry = assets[(group["part"], "audio")]
        require(all(entry[key] == value for key, value in asset_entry(group, "audio", audio).items())
                and entry["scriptSha256"] == script_digest(group), f"Outdated audio manifest for {audio.name}")
        cues = entry["cues"]
        require([(cue["kind"], cue["choice"], cue["text"], cue["speakerId"]) for cue in cues] ==
                [(kind, choice, text, speaker) for kind, choice, text, _, speaker, _ in audio_script(group)],
                f"Spoken order and item text differ for {audio.name}")
        verify_audio_signal(audio, cues, entry["durationMs"], ffmpeg)
    print("Verified both draft PNGs and MP3s for Mock 01. Visual/media approval remains pending.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["render", "verify"])
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    data = load_visual_replacements()
    if args.action == "render":
        render(data, ffmpeg)
    verify(data, ffmpeg)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(f"Visual draft check failed: {error}")
