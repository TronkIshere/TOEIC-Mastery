"""Render and verify mock draft photographs, conversations, talks and tables."""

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

MEDIA = EDITORIAL / "media/mock-01"
FORMS = tuple(f"mock-{number:02}" for number in range(1, 21))
CHOICES = "ABCD"
SPEAKERS = {2, 10, 15}
DIALOGUE_SPEAKERS = {8, 10, 15}


def load_groups(part, form="mock-01", *, batch=None):
    require(form in FORMS, f"Unknown mock form: {form}")
    if batch is None:
        bank = EDITORIAL / f"{form}-part-{part}-replacements.json"
        if not bank.is_file():
            return []
        batch = read(bank)
    require((batch["status"], batch["exam"], batch["part"], batch["revision"]) == ("draft", form, part, 2),
            f"Part {part} must remain a revision of {form} with draft status")
    groups = batch["groups"]
    exam = read(ROOT / "content/exams" / f"{form}.json")
    # Mock 01 keeps its first photo and conversation in the original visual batch.
    size = 1 if part == 1 else 3
    originals = [q for q in exam["questions"] if q["part"] == part]
    if form == "mock-01" and part != 4:
        originals = originals[size:]
    require([q["id"] for group in groups for q in group["questions"]] == [q["id"] for q in originals],
            f"Part {part} must use the original question numbers in order")
    require(len(groups) == len({g["family"] for g in groups}) == len(originals) // size, f"Invalid Part {part} families")
    require(len({text_key(" ".join(stimulus_words(part, group))) for group in groups}) == len(groups),
            f"Duplicate Part {part} stimulus")
    if part != 1:
        require(sum(bool(g.get("graphic")) for g in groups) == 2, "Expected two graphic-dependent draft groups")
    if part == 3:
        participant_counts = {len({line["speakerId"] for line in g["dialogue"]}) for g in groups}
        require(participant_counts == {2, 3}, "Part 3 needs two- and three-speaker conversations")
    for index, group in enumerate(groups):
        ident = group["originStimulusId"]
        original = originals[index * size:(index + 1) * size]
        questions = group["questions"]
        require(len(questions) == size and all(q["stimulusId"] == ident and q["variantFamilyId"] != group["family"]
                                              for q in original), f"Invalid question group for {ident}")
        if part == 1:
            photo = group["photo"]
            require(photo["filename"] == f"{ident}.png" and photo["source"] == "OpenAI ImageGen"
                    and all(photo[field].strip() for field in ("sourceUrl", "prompt", "alt", "visibleEvidence")),
                    f"Invalid draft photo provenance for {ident}")
            evidence = photo["visibleEvidence"]
        else:
            evidence = " ".join(stimulus_words(part, group))
            require(75 <= len(evidence.split()) <= 135, f"Invalid speech script length for {ident}")
        if part == 3:
            turns = group["dialogue"]
            speakers = [turn["speakerId"] for turn in turns]
            require(set(speakers) <= DIALOGUE_SPEAKERS and all(a != b for a, b in zip(speakers, speakers[1:])),
                    f"Invalid dialogue speaker turns for {ident}")
        if part == 4:
            require(group["speakerId"] in SPEAKERS, f"Invalid talk speaker for {ident}")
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
                    and q["evidence"] and all(s.strip() and s in evidence for s in q["evidence"]),
                    f"Invalid choices, rationale or script evidence for {q['id']}")
    return groups


def stimulus_words(part, group):
    if part == 1:
        return list(group["questions"][0]["options"].values())
    if part == 3:
        return [line["text"] for line in group["dialogue"]]
    return group["talk"]


def audio_script(part, group):
    if part == 1:
        question = group["questions"][0]
        number = f"Number {int(question['id'][-3:])}."
        return [("number", None, number, number, 2, 550), *[
            ("response", choice, question["options"][choice], f"{choice}. {question['options'][choice]}", 2, 500)
            for choice in CHOICES
        ], ("answer-window", None, "", "", None, 5000)]
    if part == 3:
        lines = [("dialogue", None, line["text"], line["text"], line["speakerId"], 330) for line in group["dialogue"]]
    else:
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
    columns = (48, 268, 506, 750)
    for index, row in enumerate([graphic["headers"], *graphic["rows"]]):
        top = 84 + index * 53
        background = "#1e3a58" if index == 0 else ("#eef4f9" if index % 2 else "#ffffff")
        foreground = "#ffffff" if index == 0 else "#172d45"
        draw.rectangle((34, top, 1026, top + 52), fill=background)
        for cell, left, right in zip(row, columns, (*columns[1:], 1016), strict=True):
            require(draw.textlength(cell, font=body) <= right - left - 16, f"Graphic text overflows a column: {cell}")
            draw.text((left, top + 13), cell, font=body, fill=foreground)
    image.save(path)


def render(part, groups, ffmpeg, form="mock-01"):
    voice = load_voice()
    media = MEDIA.parent / form / f"part-{part}"
    media.mkdir(parents=True, exist_ok=True)
    assets = []
    for group in groups:
        ident = group["originStimulusId"]
        audio = media / f"{ident}.mp3"
        script = audio_script(part, group)
        cues = synthesize_mp3(voice, ffmpeg, audio, script)
        assets.append({**asset_record(group, audio, "audio"), "scriptSha256": digest(script),
                       "durationMs": cues[-1]["endMs"], "cues": cues})
        if graphic := group.get("graphic"):
            image = media / f"{ident}.png"
            draw_table(graphic, image)
            assets.append({**asset_record(group, image, "visual"), **check_png(image, ffmpeg),
                           "graphicSha256": digest(graphic)})
        if photo := group.get("photo"):
            image = media / photo["filename"]
            assets.append({**asset_record(group, image, "visual"), **check_png(image, ffmpeg),
                           "photoBriefSha256": digest(photo)})
    manifest = {"status": "draft", "exam": form, "editorialListenThrough": "pending", "rightsApproval": "pending",
                "engine": f"Piper {version('piper-tts')}", "source": VOICE_SOURCE,
                "modelSha256": MODEL_SHA, "assets": assets}
    (media / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def matching_assets(part, groups, form="mock-01"):
    media = MEDIA.parent / form / f"part-{part}"
    path = media / "manifest.json"
    if not groups or not path.is_file():
        return {}
    manifest = read(path)
    require(manifest["status"] == "draft" and manifest.get("exam", "mock-01") == form and manifest["rightsApproval"] == "pending"
            and manifest["editorialListenThrough"] == "pending" and manifest["modelSha256"] == MODEL_SHA,
            f"Part {part} draft has unexpected provenance or status")
    assets = {entry["filename"]: entry for entry in manifest["assets"]}
    expected_count = len(groups) + sum("graphic" in group or "photo" in group for group in groups)
    require(len(assets) == len(manifest["assets"]) == expected_count, f"Wrong number of Part {part} assets")
    require(len({entry["sha256"] for entry in assets.values()}) == len(assets), f"Shared Part {part} asset")
    for group in groups:
        ident = group["originStimulusId"]
        audio = media / f"{ident}.mp3"
        entry = assets[audio.name]
        require(all(entry[k] == value for k, value in asset_record(group, audio, "audio").items())
                and entry["scriptSha256"] == digest(audio_script(part, group)), f"Mismatch in audio {ident}")
        if graphic := group.get("graphic"):
            image = media / f"{ident}.png"
            entry = assets[image.name]
            require(all(entry[k] == value for k, value in asset_record(group, image, "visual").items())
                    and entry["graphicSha256"] == digest(graphic), f"Mismatch in graphic {ident}")
        if photo := group.get("photo"):
            image = media / photo["filename"]
            entry = assets[image.name]
            require(all(entry[k] == value for k, value in asset_record(group, image, "visual").items())
                    and entry["photoBriefSha256"] == digest(photo), f"Mismatch in photo {ident}")
    return assets


def verify(part, groups, ffmpeg, form="mock-01"):
    assets = matching_assets(part, groups, form)
    require(assets, f"Render Part {part} drafts before verifying media")
    media = MEDIA.parent / form / f"part-{part}"
    for group in groups:
        ident = group["originStimulusId"]
        audio = media / f"{ident}.mp3"
        entry = assets[audio.name]
        expected = [(kind, choice, text, speaker) for kind, choice, text, _, speaker, _ in audio_script(part, group)]
        require([(cue["kind"], cue["choice"], cue["text"], cue["speakerId"]) for cue in entry["cues"]] == expected,
                f"Cue text or order differs for {ident}")
        verify_audio_signal(audio, entry["cues"], entry["durationMs"], ffmpeg)
        if "graphic" in group or "photo" in group:
            image = media / f"{ident}.png"
            require(all(assets[image.name][k] == value for k, value in check_png(image, ffmpeg).items()),
                    f"Incorrect image dimensions for {ident}")
    print(f"Verified {len(groups)} draft recordings and {len(assets) - len(groups)} draft images in {form} Part {part}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("validate", "render", "verify"))
    parser.add_argument("--part", type=int, choices=(1, 3, 4), default=4)
    parser.add_argument("--form", choices=FORMS, default="mock-01")
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    groups = load_groups(args.part, args.form)
    require(groups, f"Missing {args.form} Part {args.part} drafts")
    if args.action == "validate":
        print(f"Validated the draft structure and evidence for {len(groups)} Part {args.part} groups.")
        return
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    if args.action == "render":
        sys.path.insert(0, str(CACHE / "graphics-python"))
        render(args.part, groups, ffmpeg, args.form)
    verify(args.part, groups, ffmpeg, args.form)


if __name__ == "__main__":
    try:
        main()
    except (ImportError, KeyError, OSError, subprocess.SubprocessError, ValueError) as error:
        sys.exit(f"Listening draft check failed: {error}")
