"""Assemble Mock 01's verified draft clips for a private, continuous listen-through."""

import argparse
import json
import subprocess
import sys
import tempfile
import wave
from collections import Counter
from pathlib import Path

from editorial_part2 import CACHE, MEDIA as PART2_MEDIA
from editorial_part2 import RATE, ROOT, hash_file, load_replacements, load_voice, matching_draft_media, read, require
from editorial_part2 import synthesize_mp3, verify_audio_signal
from editorial_talks import MEDIA as LISTENING_MEDIA
from editorial_talks import load_groups, matching_assets
from editorial_visuals import MEDIA as VISUAL_MEDIA
from editorial_visuals import load_visual_replacements, matching_visual_drafts

REVIEW = ROOT / ".content-audit/mock-01"
INSTRUCTIONS = {
    1: "Part one. Look at the photograph for each question. You will hear four statements. Choose the statement that best describes what is visible in the photograph.",
    2: "Part two. Listen to a question or statement and three possible responses. Select the response that fits best. You will hear each set once.",
    3: "Part three. Listen to each conversation and answer the three questions that follow it. When a question refers to a graphic, use both the conversation and the graphic to decide.",
    4: "Part four. Listen to each talk and answer its three questions. Some questions ask you to look at a graphic. Select your answers before the next talk begins.",
}


def verified_clips():
    exam = read(ROOT / "content/exams/mock-01.json")
    seed_questions = [q for q in exam["questions"] if q["part"] < 5]
    origins = {q["id"]: q["stimulusId"] for q in seed_questions}
    matched = matching_draft_media(load_replacements())
    clips = []
    for asset in read(PART2_MEDIA / "manifest.json")["assets"]:
        if (item := asset["itemId"]) in origins:
            require(item in matched, f"Unverified Part 2 clip for {item}")
            clips.append((2, origins[item], [item], PART2_MEDIA / asset["filename"], asset))
    visual = load_visual_replacements()
    require(matching_visual_drafts(visual), "The first visual groups need verified draft files")
    visual_assets = {a["part"]: a for a in read(VISUAL_MEDIA / "manifest.json")["assets"] if a["kind"] == "audio"}
    for group in visual["groups"]:
        part = group["part"]
        asset = visual_assets[part]
        clips.append((part, group["originStimulusId"], [q["id"] for q in group["questions"]],
                      VISUAL_MEDIA / asset["filename"], asset))
    for part in (1, 3, 4):
        groups = load_groups(part)
        assets = matching_assets(part, groups)
        require(assets, f"Part {part} needs verified draft media")
        for group in groups:
            origin = group["originStimulusId"]
            asset = assets[f"{origin}.mp3"]
            clips.append((part, origin, [q["id"] for q in group["questions"]],
                          LISTENING_MEDIA / f"part-{part}" / asset["filename"], asset))
    clips.sort(key=lambda clip: clip[2][0])
    require(Counter(clip[0] for clip in clips) == {1: 6, 2: 25, 3: 13, 4: 10}
            and [q for clip in clips for q in clip[2]] == [q["id"] for q in seed_questions]
            and all(all(origins[q] == origin for q in qids) for _, origin, qids, _, _ in clips)
            and len({clip[4]["sha256"] for clip in clips}) == len(clips),
            "The draft Listening clips must cover the original 100 question slots exactly once")
    return clips


def decode(path, ffmpeg):
    return subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-f", "s16le", "-ar", str(RATE),
                           "-ac", "1", "pipe:1"], capture_output=True, check=True).stdout


def append_cues(target, local_cues, offset_ms, part, group_id, qids):
    active_ids = qids
    questions = iter(qids)
    for cue in local_cues:
        if cue["kind"] == "question":
            active_ids = [next(questions)]
        target.append({**cue, "startMs": cue["startMs"] + offset_ms, "endMs": cue["endMs"] + offset_ms,
                       "part": part, "groupId": group_id, "questionIds": active_ids})
    if part in (3, 4) and qids:
        require(sum(cue["kind"] == "question" for cue in local_cues) == len(qids),
                f"Missing spoken question cue in {group_id}")


def assemble(ffmpeg):
    clips = verified_clips()
    REVIEW.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=REVIEW) as directory:
        staging = Path(directory)
        raw = staging / "listening.wav"
        mp3 = staging / "listening-review.mp3"
        cues, groups = [], []
        voice = load_voice()
        active_part = None
        with wave.open(str(raw), "wb") as output:
            output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            for part, origin, qids, source, asset in clips:
                if active_part != part:
                    instruction_file = staging / f"instruction-{part}.mp3"
                    text = INSTRUCTIONS[part]
                    local_cues = synthesize_mp3(voice, ffmpeg, instruction_file, [
                        ("instruction", None, text, text, 2, 0), ("answer-window", None, "", "", None, 1200),
                    ])
                    append_cues(cues, local_cues, round(output.tell() * 1000 / RATE), part, None, [])
                    output.writeframesraw(decode(instruction_file, ffmpeg))
                    active_part = part
                start = round(output.tell() * 1000 / RATE)
                audio = decode(source, ffmpeg)
                require(len(audio) % 2 == 0 and round(len(audio) * 500 / RATE) >= asset["cues"][-1]["endMs"],
                        f"Cue extends beyond decoded audio: {source.name}")
                output.writeframesraw(audio)
                append_cues(cues, asset["cues"], start, part, origin, qids)
                groups.append({"part": part, "groupId": origin, "questionIds": qids, "startMs": start,
                               "endMs": round(output.tell() * 1000 / RATE), "sourceSha256": asset["sha256"]})
            duration = round(output.tell() * 1000 / RATE)
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(raw), "-c:a", "libmp3lame", "-b:a", "64k",
                        str(mp3)], capture_output=True, check=True)
        verify_audio_signal(mp3, cues, duration, ffmpeg)
        report = {"status": "draft-review-only", "examId": "mock-01", "editorialListenThrough": "pending",
                  "rightsApproval": "pending", "durationMs": duration, "strictTimingTargetMs": 2_700_000,
                  "audio": mp3.name, "sha256": hash_file(mp3), "groups": groups, "cues": cues}
        (staging / "listening-review.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        mp3.replace(REVIEW / mp3.name)
        (staging / "listening-review.json").replace(REVIEW / "listening-review.json")
    print(f"Mock 01 listening review: {len(groups)} groups, {duration / 60000:.1f} measured minutes. Review and rights pending.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg = get_ffmpeg_exe()
    assemble(ffmpeg)


if __name__ == "__main__":
    try:
        main()
    except (ImportError, KeyError, OSError, StopIteration, subprocess.SubprocessError, ValueError) as error:
        sys.exit(f"Listening assembly failed: {error}")
