"""Assemble original self-study examples and standalone editorial rewrites."""

import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from content_pipeline import editorial, normalized, read, rows, verify_curriculum, write
from verify_release import require


def export_study_exercises(root, curriculum):
    library = read(Path("content/manifest.json"))
    extras = read(Path("content/editorial/study-extras.json"))
    by_code = {node["code"]: node["id"] for node in curriculum if node["code"]}
    rewrites = {ident: edit for ident, edit in editorial().items() if edit.get("candidateFamily")}
    completed_banks = extras.get("completedBanks", {})
    skills = []
    files = []
    prompts = set()
    families = set()

    def publish(skill, questions, answers, stimuli):
        counts = Counter(question["pool"] for question in questions)
        if not questions:
            return
        for question in questions:
            answer = answers[question["id"]]
            choices = {option["id"] for option in question["options"]}
            prompt = normalized(question["stem"])
            require(prompt not in prompts and question["family"] not in families,
                    f"Repeated public example: {question['id']}")
            require(choices == set(answer["rationale"]) and answer["answerId"] in choices
                    and len(choices) == len({normalized(option["text"]) for option in question["options"]})
                    and all(reason.strip() for reason in answer["rationale"].values()),
                    f"Incomplete public answer: {question['id']}")
            require(not question.get("stimulusId") or question["stimulusId"] in stimuli,
                    f"Missing public stimulus: {question['id']}")
            prompts.add(prompt)
            families.add(question["family"])
        skill_id = skill["id"]
        for kind, pack in (
            ("questions", {"questions": questions, "stimuli": stimuli}), ("answers", answers),
        ):
            path = f"{kind}/{skill_id}.json"
            write(root / path, pack)
            files.append(path)
        skills.append({**skill, "approved": 0, "target": 300, "draftPractice": 0, "draftTest": 0,
                       "studyPractice": counts["practice"], "studyCheck": counts["topic-test"],
                       "families": len(questions)})

    for bucket in library["buckets"]:
        additions = completed_banks.get(bucket["id"], {})
        if not additions and not any(ident.startswith(bucket["id"] + "-") for ident in rewrites):
            continue
        questions, answers = [], {}
        for original in rows(Path(bucket["path"])):
            source_id = original["id"]
            edit = additions.get(source_id) or rewrites.get(source_id)
            if not edit:
                continue
            require(edit["candidateFamily"] == f"editorial-{source_id}" and not original.get("stimulusId")
                    and normalized(edit["stem"]) != normalized(original["stem"]) and edit["sourceRefs"],
                    f"Public practice requires a standalone original rewrite: {source_id}")
            ident = f"study-{source_id}"
            questions.append({
                "id": ident, "revision": edit["revision"], "skill": bucket["id"], "family": edit["candidateFamily"],
                "nodeIds": bucket["sourceNodeIds"], "status": "study", "type": "mcq",
                "pool": original["pool"].removesuffix("-draft"), "stem": edit["stem"],
                "options": [{"id": key, "text": value} for key, value in edit["options"].items()],
            })
            answers[ident] = {**edit["explanation"], "answerId": edit["answerId"], "rationale": edit["rationale"]}
        if additions:
            counts = Counter(question["pool"] for question in questions)
            require(counts == {"practice": 200, "topic-test": 100}
                    and additions.keys() <= {q["id"].removeprefix("study-") for q in questions},
                    f"Incomplete 200/100 study bank: {bucket['id']}")
        publish({**{key: bucket[key] for key in ("id", "title", "kind")}, "nodeIds": bucket["sourceNodeIds"]},
                questions, answers, {})

    for sample in extras["skills"]:
        skill = {key: sample[key] for key in ("id", "title", "kind")}
        skill["nodeIds"] = [by_code[code] for code in sample["codes"]]
        questions, answers = [], {}
        for i, entry in enumerate(sample["questions"], 1):
            ident = f"study-{sample['id']}-{i:02d}"
            stem, options, correct, rationale, rule, evidence = entry["question"]
            require(len(options) == len(rationale) and 0 <= correct < len(options), f"Incomplete example {ident}")
            choices = [chr(65 + index) for index in range(len(options))]
            question = {"id": ident, "revision": 1, "skill": sample["id"], "family": ident,
                        "status": "study", "type": "mcq", "nodeIds": skill["nodeIds"], "stem": stem,
                        "pool": entry.get("pool", "practice"),
                        "options": [{"id": key, "text": value} for key, value in zip(choices, options)]}
            if sample.get("part"):
                question["part"] = sample["part"]
            if entry.get("stimulusId"):
                question["stimulusId"] = entry["stimulusId"]
            questions.append(question)
            answers[ident] = {"answerId": choices[correct], "rationale": dict(zip(choices, rationale)),
                              "correctReasonVi": rationale[correct], "ruleVi": rule,
                              "recognitionTipVi": "Đối chiếu thông tin được trích ở phần bằng chứng.",
                              "evidence": evidence}
            if entry.get("transcript"):
                answers[ident]["transcript"] = entry["transcript"]
            if entry.get("documentEvidence"):
                documents = {doc["id"]: doc["text"] for doc in sample["stimuli"][entry["stimulusId"]]["documents"]}
                require(all(doc in documents and all(quote in documents[doc] for quote in quotes)
                            for doc, quotes in entry["documentEvidence"].items()),
                        f"Reading evidence does not match its document: {ident}")
                answers[ident]["documentEvidence"] = entry["documentEvidence"]
        publish(skill, questions, answers, sample.get("stimuli", {}))

    return skills, files


def export_study_vocabulary(root, curriculum, blocks):
    verify_curriculum(curriculum, blocks)
    source = Path("content/source")
    records = rows(source / "vocabulary.jsonl")
    headings = {node["id"]: node["code"] for node in curriculum["headings"]}
    legacy = read(Path("content/editorial/study-extras.json"))["vocabulary"]
    raw = defaultdict(list)
    groups = defaultdict(list)
    ids = set()

    def normalize(text):
        return " ".join(unicodedata.normalize("NFC", text).replace("\u200b", "").split())

    for block in blocks:
        contents = [[block["text"]]] if block["kind"] == "paragraph" else block["rows"]
        raw[block["nodeId"]].extend([normalize(cell) for cell in line] for line in contents)

    for record in records:
        code = record["chapterCodes"][0]
        heading = headings[record["sourceNodeId"]] or ""
        term, sense, example = (normalize(record[key]) for key in ("term", "meaningVi", "example"))
        require(heading == code or heading.startswith(code + "."), f"Vocabulary chapter mismatch: {record['id']}")
        if code == "32E":
            word, _, usage = term.partition(" — ")
            matches = bool(usage) and usage == example and any(
                cells and cells[0] == word and f"{sense}: {example}" in cells[1:]
                for cells in raw[record["sourceNodeId"]]
            )
        else:
            matches = any(all(value in " ".join(cells) for value in (term, sense, example))
                          for cells in raw[record["sourceNodeId"]])
        require(term and sense and matches, f"Vocabulary does not match the Word source: {record['id']}")
        # Reuse the flashcard ID for terms people may already be reviewing.
        old_id = next((f"lex-{record['sourceNodeId']}-{re.sub(r'[^a-z0-9]+', '-', old.casefold()).strip('-')}"
                       for old, _, _ in legacy.get(code, []) if old.casefold() == term.casefold()
                       and heading == code), None)
        ident = old_id or record["id"]
        require(ident not in ids, f"Repeated vocabulary ID: {ident}")
        ids.add(ident)
        groups[code].append({"id": ident, "term": term, "meaningVi": sense, "example": example,
                             "sourceNodeId": record["sourceNodeId"], "chapterCodes": record["chapterCodes"]})

    topics = [node for node in curriculum["headings"] if node["code"] in groups]
    require(len(topics) == len(groups), "Every vocabulary topic needs a unique Word heading")
    files = []
    for node in topics:
        path = f"vocab/{node['id']}.json"
        write(root / path, groups[node["code"]])
        files.append(path)
    return [node["id"] for node in topics], len(records), files
