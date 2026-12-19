"""Refresh the study vocabulary and checksums without rewriting lessons, exercises or mocks."""
from pathlib import Path
from content_pipeline import read, rows, write
from export_study_exercises import export_study_vocabulary
from verify_release import require, sha256


def main():
    root = Path("public/study")
    source = Path("content/source")
    manifest = read(root / "manifest.json")
    nodes, count, paths = export_study_vocabulary(root, read(source / "curriculum.json"),
                                                 rows(source / "blocks.jsonl"))
    require((nodes, count) == (manifest["vocabNodes"], manifest["vocabCount"]),
            "Vocabulary inventory changed. Run the full study export.")
    index = {k: v for k, v in read(root / "files.json").items()
             if not k.startswith(("vocab/", "audio/vocab/"))}
    index.update({path: sha256(root / path) for path in paths})
    write(root / "files.json", dict(sorted(index.items())))
    print(f"Exported {count} cards in {len(nodes)} chapters, {len(paths)-len(nodes)} pronunciations.")


if __name__ == "__main__":
    main()
