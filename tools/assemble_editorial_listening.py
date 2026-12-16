"""Assemble verified mock draft clips for a private, continuous listen-through."""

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
from editorial_talks import FORMS, load_groups, matching_assets
from editorial_visuals import MEDIA as VISUAL_MEDIA
from editorial_visuals import load_visual_replacements, matching_visual_drafts
from verify_release import LISTENING_MAX_MS, LISTENING_MIN_MS

REVIEW = ROOT / ".content-audit/mock-01"
SPEECH_TEMPO = 0.68
PHOTO_OR_RESPONSE_MS = 5000
WRITTEN_RESPONSE_MS = 8000
GRAPHIC_RESPONSE_MS = 12000
WRITTEN_PREVIEW_MS = 11000
GRAPHIC_PREVIEW_MS = 14000
INSTRUCTIONS = {
    1: "Part one. Each question is based on a photograph. Look carefully at the people, the objects, and where they are. "
       "Four statements will be read once. Select the statement supported by what you can see. For example, if a photo shows a "
       "worker setting a carton on a shelf, a statement about placing the carton fits the photo. A statement about carrying it "
       "out of the room describes a different action. There are six photographs in this part.",
    2: "Part two. You will hear a question or a statement and then three possible replies. Choose the reply that makes sense in "
       "that situation. For example, if someone asks where to return a library key, a reply naming the service desk gives them "
       "the information they need. You will hear each prompt and its replies once. The letters are available for you to select "
       "after the replies. This part begins with question seven.",
    3: "Part three. Each conversation is followed by three questions. Before the conversation starts, use the preview interval to "
       "glance at the written questions and any graphic. Listen for the speakers' purpose as well as the details they mention. "
       "The questions will be read aloud after the conversation. Read the choices on screen. When a question directs you to the "
       "graphic, combine its information with what you heard. The next group begins after the last response interval.",
    4: "Part four. Each recording has one speaker and is followed by three questions. Preview the written questions for each talk. "
       "Then listen for what the speaker wants the audience to know or do. The choices are displayed with the questions. "
       "Select one choice per question during the response intervals. If there is a graphic, check the relevant entries before "
       "choosing your answer. At the end of this part you will move to Reading.",
}


def verified_clips(form="mock-01"):
    exam = read(ROOT / "content/exams" / f"{form}.json")
    seed_questions = [q for q in exam["questions"] if q["part"] < 5]
    origins = {q["id"]: q["stimulusId"] for q in seed_questions}
    matched = matching_draft_media(load_replacements())
    clips = []
    for asset in read(PART2_MEDIA / "manifest.json")["assets"]:
        if (item := asset["itemId"]) in origins:
            require(item in matched, f"Unverified Part 2 clip for {item}")
            clips.append((2, origins[item], [item], PART2_MEDIA / asset["filename"], asset))
    if form == "mock-01":
        visual = load_visual_replacements()
        require(matching_visual_drafts(visual), "The first visual groups need verified draft files")
        visual_assets = {a["part"]: a for a in read(VISUAL_MEDIA / "manifest.json")["assets"] if a["kind"] == "audio"}
        for group in visual["groups"]:
            part = group["part"]
            asset = visual_assets[part]
            clips.append((part, group["originStimulusId"], [q["id"] for q in group["questions"]],
                          VISUAL_MEDIA / asset["filename"], asset))
    for part in (1, 3, 4):
        groups = load_groups(part, form)
        assets = matching_assets(part, groups, form)
        require(assets, f"{form} Part {part} needs verified draft media")
        for group in groups:
            origin = group["originStimulusId"]
            asset = assets[f"{origin}.mp3"]
            clips.append((part, origin, [q["id"] for q in group["questions"]],
                          LISTENING_MEDIA.parent / form / f"part-{part}" / asset["filename"], asset))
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


def clock_ms(output):
    return round(output.tell() * 1000 / RATE)


def frame_byte(ms):
    return round(ms * RATE / 1000) * 2


def paced_speech(audio, ffmpeg, tempo):
    # A short tail lets the tempo filter flush the last speech frames.
    return subprocess.run([ffmpeg, "-v", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
                           "-i", "pipe:0", "-af", f"apad=pad_dur=0.05,atempo={tempo}",
                           "-f", "s16le", "pipe:1"], input=audio, capture_output=True, check=True).stdout


def write_cue(output, cues, audio, kind, part, group_id, qids, *, text="", choice=None, speaker_id=None):
    require(bool(audio) and len(audio) % 2 == 0, f"Empty or truncated {kind} cue in Part {part}")
    start = clock_ms(output)
    output.writeframesraw(audio)
    cues.append({"kind": kind, "choice": choice, "text": text, "speakerId": speaker_id,
                 "startMs": start, "endMs": clock_ms(output), "part": part,
                 "groupId": group_id, "questionIds": qids})


def narration_clips(clips, staging, ffmpeg):
    script = {f"part-{part}": ("instruction", text) for part, text in INSTRUCTIONS.items()}
    for part, group_id, qids, _, _ in clips:
        first = int(qids[0][-3:])
        if part == 2:
            script[group_id] = ("number", f"Number {first}.")
        if part in (3, 4):
            last = int(qids[-1][-3:])
            script[group_id] = ("group-announcement", f"Questions {first} to {last}. Read ahead now.")
    script["end"] = ("instruction", "The Listening section is complete. You can now begin Reading.")
    source = staging / "narration.mp3"
    cues = synthesize_mp3(load_voice(), ffmpeg, source, [
        (kind, None, text, text, 2, 150) for kind, text in script.values()
    ])
    audio = decode(source, ffmpeg)
    return {key: (cue, audio[frame_byte(cue["startMs"]):frame_byte(cue["endMs"])])
            for key, cue in zip(script, cues, strict=True)}


def write_narration(output, cues, clip, part, group_id, qids, ffmpeg, tempo):
    cue, audio = clip
    write_cue(output, cues, paced_speech(audio, ffmpeg, tempo), cue["kind"], part, group_id, qids,
              text=cue["text"], speaker_id=cue["speakerId"])


def asks_for_graphic(cue):
    return cue["kind"] == "question" and cue["text"].casefold().startswith("look at the graphic")


def write_group(output, cues, part, origin, qids, source, asset, ffmpeg, tempo):
    audio = decode(source, ffmpeg)
    local = asset["cues"]
    cursor = 0
    active_ids = qids
    questions = iter(qids)
    answer_ms = PHOTO_OR_RESPONSE_MS
    require(sum(c["kind"] == "answer-window" for c in local) == len(qids), f"Missing response interval in {origin}")
    if part in (3, 4):
        require(sum(c["kind"] == "question" for c in local) == len(qids), f"Missing spoken question cue in {origin}")
    for cue in local:
        start, end = frame_byte(cue["startMs"]), frame_byte(cue["endMs"])
        require(cursor <= start < end <= len(audio) + 2 * round(RATE / 1000), f"Invalid source cue for {source.name}")
        output.writeframesraw(audio[cursor:start])
        kind = cue["kind"]
        if kind == "question":
            active_ids = [next(questions)]
            answer_ms = GRAPHIC_RESPONSE_MS if asks_for_graphic(cue) else WRITTEN_RESPONSE_MS
        segment = bytes(frame_byte(answer_ms)) if kind == "answer-window" else paced_speech(audio[start:end], ffmpeg, tempo)
        write_cue(output, cues, segment, kind, part, origin, active_ids,
                  text=cue["text"], choice=cue["choice"], speaker_id=cue["speakerId"])
        cursor = end
    output.writeframesraw(audio[cursor:])


def assemble(ffmpeg, form="mock-01", tempo=SPEECH_TEMPO):
    require(0.5 <= tempo <= 2, "Speech tempo must be between 0.5 and 2.0")
    clips = verified_clips(form)
    review = REVIEW.parent / form
    review.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=review) as directory:
        staging = Path(directory)
        raw = staging / "listening.wav"
        mp3 = staging / "listening-review.mp3"
        cues, groups = [], []
        narration = narration_clips(clips, staging, ffmpeg)
        active_part = None
        with wave.open(str(raw), "wb") as output:
            output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            for part, origin, qids, source, asset in clips:
                if active_part != part:
                    write_narration(output, cues, narration[f"part-{part}"], part, None, [], ffmpeg, tempo)
                    output.writeframesraw(bytes(frame_byte(800)))
                    active_part = part
                start = clock_ms(output)
                if origin in narration:
                    write_narration(output, cues, narration[origin], part, origin, qids, ffmpeg, tempo)
                    if part in (3, 4):
                        preview_ms = GRAPHIC_PREVIEW_MS if any(map(asks_for_graphic, asset["cues"])) else WRITTEN_PREVIEW_MS
                        write_cue(output, cues, bytes(frame_byte(preview_ms)), "preview-window", part, origin, qids)
                    else:
                        output.writeframesraw(bytes(frame_byte(300)))
                write_group(output, cues, part, origin, qids, source, asset, ffmpeg, tempo)
                groups.append({"part": part, "groupId": origin, "questionIds": qids, "startMs": start,
                               "endMs": clock_ms(output), "sourceSha256": asset["sha256"]})
            write_narration(output, cues, narration["end"], 4, None, [], ffmpeg, tempo)
            duration = clock_ms(output)
        require(LISTENING_MIN_MS <= duration <= LISTENING_MAX_MS, f"Measured Listening time is {duration / 60000:.2f} minutes")
        expected_answers = [[qid] for _, _, qids, _, _ in clips for qid in qids]
        require([c["questionIds"] for c in cues if c["kind"] == "answer-window"] == expected_answers
                and sum(c["kind"] == "preview-window" for c in cues) == 23, "Missing draft Listening windows")
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(raw), "-c:a", "libmp3lame", "-b:a", "64k",
                        str(mp3)], capture_output=True, check=True)
        verify_audio_signal(mp3, cues, duration, ffmpeg)
        report = {"status": "draft-review-only", "examId": form, "editorialListenThrough": "pending",
                  "rightsApproval": "pending", "durationMs": duration, "strictTimingTargetMs": 2_700_000,
                  "speechTempo": tempo,
                  "audio": mp3.name, "sha256": hash_file(mp3), "groups": groups, "cues": cues}
        (staging / "listening-review.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        mp3.replace(review / mp3.name)
        (staging / "listening-review.json").replace(review / "listening-review.json")
    print(f"{form} Listening review: {len(groups)} groups, {duration / 60000:.1f} measured minutes. Review and rights pending.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--form", choices=FORMS, default="mock-01")
    parser.add_argument("--speech-tempo", type=float, default=SPEECH_TEMPO)
    parser.add_argument("--ffmpeg")
    args = parser.parse_args()
    sys.path.insert(0, str(CACHE / "python"))
    if args.ffmpeg:
        ffmpeg = args.ffmpeg
    else:
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg = get_ffmpeg_exe()
    assemble(ffmpeg, args.form, args.speech_tempo)


if __name__ == "__main__":
    try:
        main()
    except (ImportError, KeyError, OSError, StopIteration, subprocess.SubprocessError, ValueError) as error:
        sys.exit(f"Listening assembly failed: {error}")
