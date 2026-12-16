"""Validate and render isolated Part 2 replacement drafts for editor listening review."""

import argparse
import array
import hashlib
import json
import math
import re
import subprocess
import sys
from collections import Counter
from importlib.metadata import version
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDITORIAL = ROOT / "content/editorial"
BANK = EDITORIAL / "mock-part-2-replacements.json"
MOCK01 = EDITORIAL / "mock-01-part-2-completion.json"
MEDIA = EDITORIAL / "media/mock-part-2"
CACHE = ROOT / ".editorial-cache"
VOICE = CACHE / "voice/en_US-libritts_r-medium.onnx"
VOICE_SOURCE = "https://huggingface.co/rhasspy/piper-voices/tree/3ec800d/en/en_US/libritts_r/medium"
MODEL_SHA = "10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195"
CONFIG_SHA = "b471dc60d2d8335e819c393d196d6fbf792817f40051257b269878505bc9afb3"
CHOICES = ("A", "B", "C")
RATE = 22050


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def hash_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def text_key(value):
    return " ".join(re.findall(r"\w+", value.casefold()))


def script_hash(item):
    script = [item["prompt"], *[item["options"][choice] for choice in CHOICES]]
    return hashlib.sha256(json.dumps(script, ensure_ascii=False).encode("utf-8")).hexdigest()


def matching_draft_media(data, *, allow_updated_scripts=False):
    path = MEDIA / "manifest.json"
    if not path.is_file():
        return set()
    manifest = read(path)
    require(manifest["status"] == "draft", "Draft recordings cannot leave the editorial channel")
    items = {q["id"]: q for q in data["items"]}
    seen = set()
    matched = set()
    for asset in manifest["assets"]:
        ident = asset["itemId"]
        item = items.get(ident)
        require(item and ident not in seen and asset["status"] == "draft"
                and asset["filename"] == f"{ident}.mp3" and asset["itemRevision"] == data["revision"],
                f"Misrouted draft audio for {ident}")
        file = MEDIA / asset["filename"]
        require(file.stat().st_size == asset["bytes"] and hash_file(file) == asset["sha256"],
                f"Draft audio checksum or size mismatch for {ident}")
        seen.add(ident)
        if asset["scriptSha256"] != script_hash(item):
            require(allow_updated_scripts, f"Outdated draft audio for {ident}")
            continue
        matched.add(ident)
    return matched


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def load_replacements():
    data = read(BANK)
    require(data["status"] == "draft" and data["revision"] == 2 and data["part"] == 2,
            "Part 2 replacements must remain in the draft channel")
    forms = [f"mock-{number:02}" for number in range(1, 21)]
    require([item["id"] for item in data["items"]] == [f"{form}-q007" for form in forms], "Expected one Q7 per form")
    paths = sorted(EDITORIAL.glob("mock-??-part-2-completion.json"))
    require(MOCK01 in paths, "Missing the Mock 01 Part 2 completion")
    for path in paths:
        form = path.stem.removesuffix("-part-2-completion")
        completion = read(path)
        require(form in forms and all(completion[key] == data[key] for key in ("status", "revision", "part", "sourceCodes")),
                f"Part 2 completion metadata does not match the draft bank for {form}")
        require([item["id"] for item in completion["items"]] == [f"{form}-q{number:03}" for number in range(8, 32)],
                f"Expected Q8–Q31 in the Part 2 completion for {form}")
        complete = [item for item in data["items"] if item["id"] == f"{form}-q007"] + completion["items"]
        answers = Counter(item["answer"] for item in complete)
        require(set(answers) == set(CHOICES) and max(answers.values()) - min(answers.values()) <= 1,
                f"Balance keyed letters in the complete Part 2 draft for {form}")
        data["items"].extend(completion["items"])
    data["items"].sort(key=lambda item: item["id"])
    codes = {n["code"] for n in read(ROOT / "content/source/curriculum.json")["headings"]}
    require(set(data["sourceCodes"]) <= codes, "A replacement refers to a chapter missing from the source")
    source_prompts = set()
    source_families = set()
    source_questions = {}
    for exam_file in sorted((ROOT / "content/exams").glob("mock-*.json")):
        exam = read(exam_file)
        source_families.update(q["variantFamilyId"] for q in exam["questions"])
        source_questions.update((q["id"], q) for q in exam["questions"] if q["part"] == 2)
        for stimulus in exam["stimuli"]:
            if stimulus["part"] == 2:
                source_prompts.add(text_key(stimulus["audioTranscript"][0]["text"]))
    with (ROOT / "content/stimuli/practice-stimuli.jsonl").open(encoding="utf-8") as stream:
        for line in stream:
            stimulus = json.loads(line)
            if stimulus["part"] == 2:
                source_prompts.add(text_key(stimulus["audioTranscript"][0]["text"]))
    with (ROOT / "content/questions/part-2.jsonl").open(encoding="utf-8") as stream:
        source_families.update(json.loads(line)["variantFamilyId"] for line in stream)

    prompts = set()
    families = set()
    focuses = set()
    for item in data["items"]:
        ident = item["id"]
        source = source_questions.get(ident)
        require(source is not None and source["number"] == int(ident[-3:])
                and source["revision"] < data["revision"], f"Replacement no longer matches {ident}")
        family = item["family"]
        prompt = text_key(item["prompt"])
        focus = text_key(item["focus"])
        require(prompt and prompt not in prompts and prompt not in source_prompts, f"Reused prompt in {ident}")
        require(family and family not in families and family not in source_families, f"Reused family in {ident}")
        require(focus and focus not in focuses, f"Reused declared skill focus in {ident}")
        prompts.add(prompt)
        families.add(family)
        focuses.add(focus)
        require(set(item["options"]) == set(item["reasonsVi"]) == set(CHOICES)
                and item["answer"] in CHOICES
                and len({text_key(text) for text in item["options"].values()}) == 3
                and len({text_key(text) for text in item["reasonsVi"].values()}) == 3
                and all(len(text.split()) >= 4 for text in item["reasonsVi"].values()),
                f"Invalid options or rationales in {ident}")
        require(item["translationVi"].strip() and text_key(item["evidence"])
                and text_key(item["evidence"]) in text_key(item["options"][item["answer"]]),
                f"Evidence must occur in the keyed response for {ident}")
    return data


def quiet(samples, count):
    samples.extend(array.array("h", [0]) * round(RATE * count / 1000))


def load_voice():
    from piper import PiperVoice

    require(hash_file(VOICE) == MODEL_SHA and hash_file(Path(str(VOICE) + ".json")) == CONFIG_SHA,
            "The locally downloaded voice must match the recorded model and config checksums")
    voice = PiperVoice.load(VOICE)
    require(voice.config.sample_rate == RATE, "Unexpected sample rate")
    return voice


def synthesize_mp3(voice, ffmpeg, path, script):
    from piper import SynthesisConfig

    samples = array.array("h")
    cues = []
    quiet(samples, 250)
    for kind, choice, transcript, spoken, speaker_id, milliseconds in script:
        start = len(samples)
        if kind == "answer-window":
            quiet(samples, milliseconds)
        else:
            config = SynthesisConfig(speaker_id=speaker_id, length_scale=1.03)
            for chunk in voice.synthesize(spoken, syn_config=config):
                samples.frombytes(chunk.audio_int16_bytes)
        require(len(samples) > start, f"Empty synthesis for {path.name}:{kind}")
        cues.append({
            "kind": kind, "choice": choice, "text": transcript, "speakerId": speaker_id,
            "startMs": round(start * 1000 / RATE), "endMs": round(len(samples) * 1000 / RATE),
        })
        if kind != "answer-window":
            quiet(samples, milliseconds)
    amplitude = max(abs(sample) for sample in samples)
    require(amplitude > 100, f"Audio level too low in {path.name}")
    normalized = array.array("h", (round(sample * 20000 / amplitude) for sample in samples))
    subprocess.run([
        ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
        "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "64k", str(path),
    ], input=normalized.tobytes(), check=True)
    return cues


def render(data, ffmpeg):
    MEDIA.mkdir(parents=True, exist_ok=True)
    reusable = matching_draft_media(data, allow_updated_scripts=True)
    existing = {row["itemId"]: row for row in read(MEDIA / "manifest.json")["assets"]} if reusable else {}
    voice = None
    assets = []
    for item in data["items"]:
        if item["id"] in reusable:
            assets.append(existing[item["id"]])
            continue
        if voice is None:
            voice = load_voice()
        lines = [("prompt", None, item["prompt"], item["prompt"], 2, 650)]
        lines.extend(("response", choice, item["options"][choice], f"{choice}. {item['options'][choice]}", 15, 500 if choice != "C" else 0)
                     for choice in CHOICES)
        lines.append(("answer-window", None, "", "", None, 5000))
        path = MEDIA / f"{item['id']}.mp3"
        cues = synthesize_mp3(voice, ffmpeg, path, lines)
        assets.append({
            "itemId": item["id"], "itemRevision": data["revision"], "scriptSha256": script_hash(item),
            "status": "draft", "filename": path.name, "sha256": hash_file(path), "bytes": path.stat().st_size,
            "durationMs": cues[-1]["endMs"], "cues": cues,
        })
    manifest = {
        "status": "draft", "editorialListenThrough": "pending", "rightsApproval": "pending",
        "engine": f"Piper {version('piper-tts')}", "source": VOICE_SOURCE, "modelSha256": MODEL_SHA,
        "modelConfigSha256": CONFIG_SHA, "voiceLocale": "en_US",
        "dataset": "LibriTTS-R", "datasetUrl": "https://www.openslr.org/141/",
        "datasetLicense": "https://creativecommons.org/licenses/by/4.0/",
        "attribution": "Rendered locally with the Rhasspy LibriTTS-R Piper voice using newly authored scripts.",
        "inputSampleRate": RATE, "assets": assets,
    }
    (MEDIA / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def verify_audio_signal(path, cues, expected_duration, ffmpeg):
    decoded = subprocess.run([
        ffmpeg, "-v", "error", "-i", str(path), "-f", "s16le", "-ar", str(RATE), "-ac", "1", "pipe:1",
    ], check=True, capture_output=True).stdout
    pcm = array.array("h")
    pcm.frombytes(decoded)
    duration = round(len(pcm) * 1000 / RATE)
    require(abs(duration - expected_duration) <= 20 and duration > 7000,
            f"Decoded duration mismatch for {path.name}")
    end = 0
    for cue in cues:
        start, finish = cue["startMs"], cue["endMs"]
        require(end <= start < finish <= duration + 1, f"Cue bounds invalid for {path.name}")
        end = finish
        segment = pcm[round(start * RATE / 1000):round(finish * RATE / 1000)]
        level = math.sqrt(sum(sample * sample for sample in segment) / len(segment))
        require(max(abs(sample) for sample in segment) < 32000, f"Clipping in a cue for {path.name}")
        if cue["kind"] in {"answer-window", "preview-window"}:
            require(level < 30, f"Unexpected sound in {cue['kind']} for {path.name}")
        else:
            require(level > 150, f"Missing or inaudible spoken cue for {path.name}")


def verify_media(data, ffmpeg):
    manifest = read(MEDIA / "manifest.json")
    require(manifest["status"] == "draft" and manifest["rightsApproval"] == "pending"
            and manifest["editorialListenThrough"] == "pending" and manifest["modelSha256"] == MODEL_SHA
            and manifest["modelConfigSha256"] == CONFIG_SHA and manifest["inputSampleRate"] == RATE
            and manifest["source"] == VOICE_SOURCE, "Unexpected provenance or approval status")
    items = data["items"]
    assets = manifest["assets"]
    require([r["itemId"] for r in assets] == [q["id"] for q in items], "Media must cover each replacement once")
    hashes = set()
    for item, asset in zip(items, assets, strict=True):
        ident = item["id"]
        cues = asset["cues"]
        require(asset["status"] == "draft" and asset["filename"] == f"{ident}.mp3"
                and asset["itemRevision"] == data["revision"] and asset["scriptSha256"] == script_hash(item),
                f"Media reference is stale or invalid for {ident}")
        require([c["kind"] for c in cues] == ["prompt", "response", "response", "response", "answer-window"]
                and [c["choice"] for c in cues] == [None, *CHOICES, None]
                and [c["text"] for c in cues] == [item["prompt"], *(item["options"][choice] for choice in CHOICES), ""]
                and cues[-1]["endMs"] - cues[-1]["startMs"] == 5000,
                f"Incorrect cue sequence or answer window for {ident}")
        path = MEDIA / asset["filename"]
        checksum = hash_file(path)
        require(checksum == asset["sha256"] and checksum not in hashes and path.stat().st_size == asset["bytes"],
                f"Checksum, size or uniqueness is invalid for {ident}")
        hashes.add(checksum)
        verify_audio_signal(path, cues, asset["durationMs"], ffmpeg)
    print(f"Verified {len(assets)} draft MP3s: SHA-256, independent files, decoded duration and cue order.")
    print("Spoken cues contain signal and answer windows are quiet. Human listen-through and rights signoff remain pending.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["validate", "render", "verify"])
    parser.add_argument("--ffmpeg", default=None, help="Explicit FFmpeg executable")
    args = parser.parse_args()
    data = load_replacements()
    print(f"{len(data['items'])} isolated Part 2 replacements validate as drafts.")
    if args.action == "validate":
        return
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    if args.action == "render":
        render(data, ffmpeg)
    verify_media(data, ffmpeg)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(f"Editorial media check failed: {error}")
