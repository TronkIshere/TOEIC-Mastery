"""Compare draft speech cues with independent, unprompted offline recognition."""

import argparse
import json
import re
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

from assemble_editorial_listening import REVIEW as ASSEMBLED_REVIEW
from editorial_part2 import MEDIA as PART2_MEDIA
from editorial_part2 import CACHE, ROOT, hash_file, load_replacements, matching_draft_media, read, require
from editorial_talks import MEDIA as LISTENING_MEDIA
from editorial_talks import FORMS, load_groups, matching_assets
from editorial_visuals import MEDIA as VISUAL_MEDIA, load_visual_replacements, matching_visual_drafts

MODEL = CACHE / "asr/tiny.en"
MODEL_REVISION = "0d3d19a32d3338f10357c0889762bd8d64bbdeba"
MODEL_SHA256 = "1a5afae06a4db91c975c9a9d78be5cc110ee4ea022ad57d55492e4550e936b2a"
REPORT = ROOT / ".content-audit/audio-transcript-review.json"
SMALL_NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()
LETTER_FORMS = {"A": {"a", "ay"}, "B": {"b", "bee"}, "C": {"c", "see"}, "D": {"d", "dee"}}


def words(text):
    text = text.casefold().replace("’", "'")
    text = re.sub(r"\b(?:a\.?m\.?|p\.?m\.?)\b", lambda m: " " + m[0].replace(".", "") + " ", text)
    text = re.sub(r"\$(\d+)\b", r"\1 dollars", text)
    text = re.sub(r"\b(\d+)%", r"\1 percent", text)
    tokens = []
    for token in re.findall(r"[a-z0-9]+(?:'[a-z]+)?", text):
        if token == "100":
            tokens.extend(("one", "hundred"))
        elif token.isdigit() and int(token) < 100:
            number = int(token)
            if number < 20:
                tokens.append(SMALL_NUMBERS[number])
            else:
                tokens.append(TENS[number // 10])
                if number % 10:
                    tokens.append(SMALL_NUMBERS[number % 10])
        else:
            tokens.append(token)
    return tokens


def difference(expected, heard):
    previous = list(range(len(heard) + 1))
    for index, token in enumerate(expected, 1):
        current = [index]
        for heard_index, actual in enumerate(heard, 1):
            current.append(min(previous[heard_index] + 1, current[-1] + 1,
                               previous[heard_index - 1] + (token != actual)))
        previous = current
    return previous[-1]


def check_asset(model, ffmpeg, path, asset):
    from numpy import frombuffer

    sample_rate = 16000
    decoded = subprocess.run([
        ffmpeg, "-v", "error", "-i", str(path), "-f", "s16le", "-ar", str(sample_rate), "-ac", "1", "pipe:1",
    ], capture_output=True, check=True).stdout
    audio = frombuffer(decoded, dtype="<i2").astype("float32") / 32768.0
    results = []
    for cue in asset["cues"]:
        if cue["kind"] in {"answer-window", "preview-window"}:
            continue
        start = round(cue["startMs"] * sample_rate / 1000)
        end = round(cue["endMs"] * sample_rate / 1000)
        segments, _ = model.transcribe(
            audio[start:end], language="en", beam_size=1, best_of=1, temperature=0.0,
            without_timestamps=True, condition_on_previous_text=False, no_speech_threshold=None,
        )
        transcript = " ".join(segment.text.strip() for segment in segments).strip()
        expected = words(cue["text"])
        heard = words(transcript)
        possible_label = LETTER_FORMS.get(cue["choice"], ())
        recognized_label = bool(heard and heard[0] in possible_label
                                and difference(expected, heard[1:]) < difference(expected, heard))
        if recognized_label:
            heard = heard[1:]
        distance = difference(expected, heard)
        results.append({
            "kind": cue["kind"], "choice": cue["choice"], "startMs": cue["startMs"], "endMs": cue["endMs"],
            "script": cue["text"], "recognizerOutput": transcript, "wordEdits": distance,
            "expectedWords": len(expected), "labelRecognized": recognized_label if cue["choice"] else None,
            "needsListeningReview": bool(distance or (cue["choice"] and not recognized_label)),
        })
    return {"filename": path.name, "sha256": asset["sha256"], "cues": results}


def with_question_numbers(asset, questions):
    numbers = iter(int(question["id"][-3:]) for question in questions)
    return {**asset, "cues": [
        {**cue, "text": f"Number {next(numbers)}. {cue['text']}"} if cue["kind"] == "question" else cue
        for cue in asset["cues"]
    ]}


def source_assets(form):
    part2 = load_replacements()
    matched = matching_draft_media(part2)
    require(len(matched) == len(part2["items"]), "Render the full draft audio before comparing it")
    assets = [
        (PART2_MEDIA / a["filename"], a) for a in read(PART2_MEDIA / "manifest.json")["assets"]
        if form == "all" or a["itemId"].startswith(f"{form}-")
    ]
    if form in {"all", "mock-01"}:
        visual = load_visual_replacements()
        require(len(matching_visual_drafts(visual)) == 4, "Render the mock photo and graphic clips before comparison")
        visual_questions = {group["part"]: group["questions"] for group in visual["groups"]}
        assets += [(VISUAL_MEDIA / a["filename"], with_question_numbers(a, visual_questions[a["part"]]))
                   for a in read(VISUAL_MEDIA / "manifest.json")["assets"] if a["kind"] == "audio"]
    for ident in FORMS if form == "all" else (form,):
        for part in (1, 3, 4):
            groups = load_groups(part, ident)
            matched = matching_assets(part, groups, ident)
            require(not groups or matched, f"Render {ident} Part {part} draft audio before comparing it")
            questions = {group["originStimulusId"]: group["questions"] for group in groups}
            assets += [(LISTENING_MEDIA.parent / ident / f"part-{part}" / filename,
                        with_question_numbers(asset, questions[asset["stimulusId"]]))
                       for filename, asset in matched.items() if asset["kind"] == "audio"]
    return assets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--form", choices=("all", *FORMS), default="all")
    selection.add_argument("--assembled", action="store_true", help="Check the calibrated Mock 01 draft recording")
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    require(MODEL.is_dir(), f"Install the recognizer model revision {MODEL_REVISION} at {MODEL}")
    model_checksum = hash_file(MODEL / "model.bin")
    require(model_checksum == MODEL_SHA256, "Local recognizer weights do not match the pinned model")
    sys.path.insert(0, str(CACHE / "asr-python"))
    from faster_whisper import WhisperModel

    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        sys.path.append(str(CACHE / "python"))
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg = get_ffmpeg_exe()
    form = "mock-01-assembled" if args.assembled else args.form
    if args.assembled:
        asset = read(ASSEMBLED_REVIEW / "listening-review.json")
        path = ASSEMBLED_REVIEW / "listening-review.mp3"
        require(asset["status"] == "draft-review-only" and asset["audio"] == path.name
                and hash_file(path) == asset["sha256"], "The calibrated draft needs a matching audio file")
        questions = [{"id": cue["questionIds"][0]} for cue in asset["cues"] if cue["kind"] == "question"]
        assets = [(path, with_question_numbers(asset, questions))]
    else:
        assets = source_assets(form)
    model = WhisperModel(str(MODEL), device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
    results = [check_asset(model, ffmpeg, path, asset) for path, asset in assets]
    cues = [cue for row in results for cue in row["cues"]]
    summary = {
        "files": len(results), "spokenCues": len(cues),
        "exactWords": sum(cue["wordEdits"] == 0 for cue in cues),
        "flaggedForListeningReview": sum(cue["needsListeningReview"] for cue in cues),
    }
    report = {
        "status": "draft-triage-only", "form": form,
        "recognizer": f"faster-whisper {version('faster-whisper')}, Systran/faster-whisper-tiny.en",
        "modelRevision": MODEL_REVISION,
        "modelSha256": model_checksum,
        "summary": summary, "files": results,
    }
    report_path = REPORT if form == "all" else REPORT.with_stem(f"{REPORT.stem}-{form}")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{summary['files']} draft audio files, {summary['spokenCues']} cues. "
          f"{summary['exactWords']} exact word comparisons, {summary['flaggedForListeningReview']} listening review flags.")
    print(f"Offline transcript triage: {report_path.relative_to(ROOT)}")


if __name__ == "__main__":
    try:
        main()
    except (ImportError, KeyError, OSError, subprocess.SubprocessError, ValueError) as error:
        sys.exit(f"Draft transcript comparison failed: {error}")
