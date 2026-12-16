"""Validate lesson guides and build isolated audio demonstrations for chapter 40B."""

import argparse
import json
import re
import subprocess
from pathlib import Path

from editorial_part2 import EDITORIAL, MODEL_SHA, VOICE_SOURCE, load_voice, synthesize_mp3
from verify_release import existing, guide_body_valid, nonblank, read, require, sha256, table_valid

MEDIA = EDITORIAL / "media/theory-40b"


def load_guides(headings, by_node):
    path = EDITORIAL / "lesson-guides.json"
    if not path.is_file():
        return {}, []
    guides = read(path)
    nodes = {node["id"]: node for node in headings}
    codes = {node["code"]: node["id"] for node in headings if node["code"]}
    expected = {node_id for node_id, blocks in by_node.items() if blocks}
    require(guides.keys() == expected,
            f"Lesson guide coverage differs from Word. Missing: {sorted(expected - guides.keys())}")
    heard = set()
    rendered = {}
    for node_id, guide in guides.items():
        blocks = {block["id"] for block in by_node[node_id]}
        related = guide.get("related", [])
        require(guide["status"] == "draft" and guide["sourceNodeId"] == node_id
                and guide["sourceBlockId"] in blocks and guide_body_valid(guide)
                and isinstance(related, list) and len(set(related)) == len(related)
                and all(code in codes and codes[code] != node_id for code in related),
                f"Invalid or unanchored lesson guide: {node_id}")
        for example in guide["examples"]:
            line = example["en"].strip().casefold()
            require(line not in heard, f"Repeated teaching example in {node_id}: {line}")
            heard.add(line)
        if re.fullmatch(r"3\.(?:[1-9]|1[0-2])", nodes[node_id]["code"] or "") and "14H.1" in codes:
            related = list(dict.fromkeys([*related, "14H.1"]))
        rendered[node_id] = {**guide, "id": f"guide-{node_id}", "kind": "guide",
                             "ruleId": f"rule-{guide['sourceBlockId']}", "related": [codes[code] for code in related]}
    assets = []
    audio_ids = {n["id"] for n in headings if re.fullmatch(r"40B\.[1-5]", n["code"] or "")}
    if audio_ids:
        receipt = read(existing(MEDIA, "manifest.json"))
        require(receipt.get("status") == "draft" and set(receipt["assets"]) == audio_ids,
                "Chapter 40B requires a separate recording for each of its five lessons")
        scripts = read(existing(MEDIA, "scripts.json"))
        require(set(scripts) == audio_ids, "The chapter 40B scripts must match the Word lessons")
        for node_id, audio in receipt["assets"].items():
            file = existing(MEDIA, f"{node_id}.mp3")
            require(audio["transcript"] == scripts[node_id] and audio["sha256"] == sha256(file)
                    and audio["bytes"] == file.stat().st_size and audio["durationMs"] > 0,
                    f"Chapter 40B audio does not match its script or receipt: {node_id}")
            require(nodes[node_id].get("code") == audio["code"], f"Wrong chapter 40B recording: {node_id}")
            url = f"media/theory-40b/{node_id}-{audio['sha256'][:12]}.mp3"
            rendered[node_id]["audio"] = {"path": url, "transcript": audio["transcript"]}
            if audio["code"] == "40B.5":
                table = rendered[node_id].pop("audioTable", None)
                require(table_valid(table), "The three-speaker scene requires an accessible train timetable")
                rendered[node_id]["audio"]["table"] = table
            assets.append((file, url))
    return rendered, assets


def render_audio(ffmpeg):
    scripts = read(existing(MEDIA, "scripts.json"))
    curriculum = read(EDITORIAL.parent / "source/curriculum.json")
    codes = {node["id"]: node["code"] for node in curriculum["headings"]
             if re.fullmatch(r"40B\.[1-5]", node["code"] or "")}
    require(scripts.keys() == codes.keys(), "Expected the five chapter 40B source IDs")
    voice = load_voice()
    result = {}
    for node_id, lines in scripts.items():
        require(isinstance(lines, list) and len(lines) >= 2
                and all(all(nonblank(line.get(key)) for key in ("speaker", "en", "vi"))
                        and type(line.get("voice")) is int for line in lines),
                f"Incomplete listening demonstration: {node_id}")
        path = MEDIA / f"{node_id}.mp3"
        synthesize_mp3(voice, ffmpeg, path,
                       [("speech", None, line["en"], line["en"], line["voice"], 550) for line in lines])
        pcm = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1",
                              "-ar", "22050", "pipe:1"], check=True, capture_output=True).stdout
        require(len(pcm) >= 44100, f"Recording is unplayable or too short: {node_id}")
        result[node_id] = {"code": codes[node_id], "sha256": sha256(path), "bytes": path.stat().st_size,
                           "durationMs": round(len(pcm) / 44.1), "transcript": lines}
    (MEDIA / "manifest.json").write_text(json.dumps(
        {"status": "draft", "synthesis": "Piper", "voiceSource": VOICE_SOURCE, "voiceSha256": MODEL_SHA,
         "scriptOrigin": "Original Vietnamese study lab demonstrations", "assets": result},
        ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    render_audio(parser.parse_args().ffmpeg)
