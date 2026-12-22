"""Index the curated supplementary Part 5 and Part 1 packs and their saved-session keys."""
from collections import Counter
from hashlib import sha256

from content_pipeline import read, write

SCENES = "part-1-scenes"


def export_extra(root, skills):
    extras = [
        ("structure-lab", "Part 5 · Điền từ theo cấu trúc câu", "structure-patterns"),
        (SCENES, "Part 1 · Nghe mô tả ảnh độc lập", "part-1"),
    ]
    skills[:] = [skill for skill in skills if skill["id"] not in {item[0] for item in extras}]
    patterns = next(skill for skill in skills if skill["id"] == "structure-patterns")
    patterns["title"] = "Part 5 · Tổng hợp bảy mẫu câu"
    files = []
    for key, title, base in extras:
        ref = next(skill for skill in skills if skill["id"] == base)
        pack = read(root / f"questions/{key}.json")
        questions = pack["questions"]
        ids = {q["id"] for q in questions}
        if len(ids) != 300 or Counter(q["pool"] for q in questions) != {"practice": 200, "topic-test": 100}:
            raise ValueError(f"Invalid supplementary question pools: {key}")
        files.append(f"questions/{key}.json")
        for prefix in ("", "archive-"):
            path = f"answers/{prefix}{key}.json"
            if read(root / path).keys() != ids:
                raise ValueError(f"Incomplete answer pack: {path}")
            files.append(path)
        skills.insert(skills.index(ref), dict(ref, id=key, title=title, families=300, studyPractice=200, studyCheck=100))
        if key == SCENES:
            files.append(f"photos/{key}/credits.txt")
            # In-progress shelf questions still point to the original numbered recordings.
            files.extend(f"audio/{key}/{i:03d}.mp3" for i in range(1, 301))
            for stimulus in pack["stimuli"].values():
                files.extend(stimulus[field].removeprefix("study/") for field in ("audio", "visual"))
    return files


if __name__ == '__main__':
    from pathlib import Path
    root = Path('public/study')
    manifest = read(root/'manifest.json')
    files = export_extra(root, manifest['skills'])
    write(root/'manifest.json', manifest)
    index = read(root/'files.json')
    files.extend(f"{prefix}structure-patterns.json" for prefix in ("questions/", "answers/", "answers/archive-"))
    for name in files + ["manifest.json"]:
        index[name] = sha256((root/name).read_bytes()).hexdigest()
    write(root/'files.json', dict(sorted(index.items())))
