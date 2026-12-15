"""Render and verify the Mock 01 Part 4 draft talks and tables."""

import argparse
import hashlib
import json
import subprocess
import sys
from importlib.metadata import version

from editorial_part2 import (
    CACHE, EDITORIAL, MODEL_SHA, ROOT, VOICE_SOURCE, hash_file, load_voice, read, require,
    synthesize_mp3, text_key, verify_audio_signal,
)
from editorial_visuals import check_png

BANK = EDITORIAL / "mock-01-part-4-replacements.json"
MEDIA = EDITORIAL / "media/mock-01/part-4"
CHOICES = "ABCD"
SPEAKERS = {2, 10, 15}


def load_talks():
    if not BANK.is_file():
        return []
    batch = read(BANK)
    require((batch["status"], batch["exam"], batch["part"], batch["revision"]) == ("draft", "mock-01", 4, 2),
            "Part 4 must remain a revision of Mock 01 with draft status")
    groups = batch["groups"]
    exam = read(ROOT / "content/exams/mock-01.json")
    originals = [q for q in exam["questions"] if q["part"] == 4]
    require([q["id"] for group in groups for q in group["questions"]] == [q["id"] for q in originals],
            "Part 4 must use the original question numbers in order")
    require(len(groups) == 10 and len({g["family"] for g in groups}) == 10, "Expected ten Part 4 talk families")
    require(len({text_key(" ".join(g["talk"])) for g in groups}) == 10, "Duplicate Part 4 talk")
    require(sum(bool(g.get("graphic")) for g in groups) == 2, "Expected two graphic-dependent draft groups")
    for index, group in enumerate(groups):
        ident = group["originStimulusId"]
        original = originals[index * 3:index * 3 + 3]
        questions = group["questions"]
        talk = " ".join(group["talk"])
        require(len(questions) == 3 and group["speakerId"] in SPEAKERS and 75 <= len(talk.split()) <= 130
                and all(q["stimulusId"] == ident and q["variantFamilyId"] != group["family"] for q in original),
                f"Invalid Part 4 script, length or question group for {ident}")
        graphic = group.get("graphic")
        graphic_questions = [q for q in questions if "graphicRows" in q]
        require(len(graphic_questions) == int(bool(graphic)), f"Invalid graphic dependency for {ident}")
        if graphic:
            rows = graphic["rows"]
            question = graphic_questions[0]
            require(bool(graphic["alt"].strip()) and bool(graphic["title"].strip())
                    and len(rows) == len(CHOICES) and all(len(row) == len(graphic["headers"]) == 4 for row in rows)
                    and [row[0] for row in rows] == question["graphicRows"] == [question["options"][k] for k in CHOICES],
                    f"Graphic rows do not match choices for {ident}")
        for q in questions:
            require(q["prompt"].strip() and q["translationVi"].strip() and q["answer"] in q["options"]
                    and set(q["options"]) == set(q["reasonsVi"]) == set(CHOICES)
                    and len({text_key(s) for s in q["options"].values() if s.strip()}) == 4
                    and len({text_key(s) for s in q["reasonsVi"].values() if len(s.split()) >= 4}) == 4
                    and q["evidence"] and all(s.strip() and s in talk for s in q["evidence"]),
                    f"Invalid choices, rationale or script evidence for {q['id']}")
    return groups


def audio_script(group):
    lines = [("talk", None, line, line, group["speakerId"], 250) for line in group["talk"]]
    for question in group["questions"]:
        prompt = question["prompt"]
        spoken = f"Number {int(question['id'][-3:])}. {prompt}"
        lines.append(("question", None, prompt, spoken, 2, 0))
        lines.append(("answer-window", None, "", "", None, 7000))
    return lines


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def asset_record(group, path, kind):
    return {"stimulusId": group["originStimulusId"], "status": "draft", "kind": kind,
            "filename": path.name, "bytes": path.stat().st_size, "sha256": hash_file(path)}


def draw_table(graphic, path):
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("RGB", (1060, 390), "#ffffff")
    draw = ImageDraw.Draw(image)
    title = ImageFont.load_default(size=34)
    body = ImageFont.load_default(size=25)
    draw.text((35, 29), graphic["title"], font=title, fill="#162a43")
    columns = (48, 268, 525, 683)
    for index, row in enumerate([graphic["headers"], *graphic["rows"]]):
        top = 84 + index * 53
        background = "#1e3a58" if index == 0 else ("#eef4f9" if index % 2 else "#ffffff")
        foreground = "#ffffff" if index == 0 else "#172d45"
        draw.rectangle((34, top, 1026, top + 52), fill=background)
        for cell, left, right in zip(row, columns, (*columns[1:], 1016), strict=True):
            require(draw.textlength(cell, font=body) <= right - left - 16, f"Graphic text overflows a column: {cell}")
            draw.text((left, top + 13), cell, font=body, fill=foreground)
    image.save(path)


def render(groups, ffmpeg):
    voice = load_voice()
    MEDIA.mkdir(parents=True, exist_ok=True)
    assets = []
    for group in groups:
        ident = group["originStimulusId"]
        audio = MEDIA / f"{ident}.mp3"
        script = audio_script(group)
        cues = synthesize_mp3(voice, ffmpeg, audio, script)
        assets.append({**asset_record(group, audio, "audio"), "scriptSha256": digest(script),
                       "durationMs": cues[-1]["endMs"], "cues": cues})
        if graphic := group.get("graphic"):
            image = MEDIA / f"{ident}.png"
            draw_table(graphic, image)
            assets.append({**asset_record(group, image, "visual"), **check_png(image, ffmpeg),
                           "graphicSha256": digest(graphic)})
    manifest = {"status": "draft", "editorialListenThrough": "pending", "rightsApproval": "pending",
                "engine": f"Piper {version('piper-tts')}", "source": VOICE_SOURCE,
                "modelSha256": MODEL_SHA, "assets": assets}
    (MEDIA / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def matching_talk_assets(groups):
    path = MEDIA / "manifest.json"
    if not groups or not path.is_file():
        return {}
    manifest = read(path)
    require(manifest["status"] == "draft" and manifest["rightsApproval"] == "pending"
            and manifest["editorialListenThrough"] == "pending" and manifest["modelSha256"] == MODEL_SHA,
            "Part 4 draft has unexpected provenance or status")
    assets = {entry["filename"]: entry for entry in manifest["assets"]}
    require(len(assets) == len(manifest["assets"]) == 12, "Expected ten talk recordings and two graphics")
    require(len({entry["sha256"] for entry in assets.values()}) == len(assets), "Part 4 assets are not independent")
    for group in groups:
        ident = group["originStimulusId"]
        audio = MEDIA / f"{ident}.mp3"
        entry = assets[audio.name]
        require(all(entry[k] == value for k, value in asset_record(group, audio, "audio").items())
                and entry["scriptSha256"] == digest(audio_script(group)), f"Mismatch in talk {ident}")
        if graphic := group.get("graphic"):
            image = MEDIA / f"{ident}.png"
            entry = assets[image.name]
            require(all(entry[k] == value for k, value in asset_record(group, image, "visual").items())
                    and entry["graphicSha256"] == digest(graphic), f"Mismatch in graphic {ident}")
    return assets


def verify(groups, ffmpeg):
    assets = matching_talk_assets(groups)
    require(assets, "Render the Part 4 drafts before verifying media")
    for group in groups:
        ident = group["originStimulusId"]
        audio = MEDIA / f"{ident}.mp3"
        entry = assets[audio.name]
        expected = [(kind, choice, text, speaker) for kind, choice, text, _, speaker, _ in audio_script(group)]
        require([(cue["kind"], cue["choice"], cue["text"], cue["speakerId"]) for cue in entry["cues"]] == expected,
                f"Cue text or order differs for {ident}")
        verify_audio_signal(audio, entry["cues"], entry["durationMs"], ffmpeg)
        if "graphic" in group:
            image = MEDIA / f"{ident}.png"
            require(all(assets[image.name][k] == value for k, value in check_png(image, ffmpeg).items()),
                    f"Incorrect graphic dimensions for {ident}")
    print(f"Verified {len(groups)} draft recordings and {len(assets) - len(groups)} draft graphics in Mock 01 Part 4.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("validate", "render", "verify"))
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    groups = load_talks()
    require(groups, "Missing Mock 01 Part 4 drafts")
    if args.action == "validate":
        print(f"Validated the draft structure and evidence for {len(groups)} Part 4 groups.")
        return
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    if args.action == "render":
        sys.path.insert(0, str(CACHE / "graphics-python"))
        render(groups, ffmpeg)
    verify(groups, ffmpeg)


if __name__ == "__main__":
    try:
        main()
    except (ImportError, KeyError, OSError, subprocess.SubprocessError, ValueError) as error:
        sys.exit(f"Part 4 draft check failed: {error}")
