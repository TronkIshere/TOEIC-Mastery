"""Assemble original self-study examples and standalone editorial rewrites."""

import re
import unicodedata
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from random import Random

from content_pipeline import editorial, normalized, read, rows, verify_curriculum, write
from study_explanations import preserve_guides
from tense_part5 import replace_meaning
from verify_release import require
from vocabulary_enrichment import enrich


def word_family(term):
    head = re.split(r"\s+[—–]\s+", term, maxsplit=1)[0]
    lemma = re.sub(r"\s*\((?:n|v|adj|adv|prep|conj|noun|verb)\.?\)\s*$", "", normalized(head))
    return re.sub(r"\W+", " ", lemma).strip()


def vocabulary_questions(cards, choices, used, skill, node, rng):
    active = []
    for card in cards:
        family = word_family(card["term"])
        if family and family not in used and card["meaningVi"].strip():
            active.append(card)
            used.add(family)
        if len(active) == 300:
            break
    rng.shuffle(active)
    test_count = len(active) // 3
    questions, answers = [], {}
    for i, card in enumerate(active):
        meaning = card["meaningVi"]
        source = card.get("example") or card["term"]
        meaning_words = set(re.findall(r"\w+", normalized(meaning)))
        lemma = word_family(card["term"])
        local = list(cards)
        fallback = list(choices)
        rng.shuffle(local)
        rng.shuffle(fallback)
        wrong = {}
        for alternative in [*local, *fallback]:
            candidate = alternative["meaningVi"]
            key = normalized(candidate)
            words = set(re.findall(r"\w+", key))
            if (key == normalized(meaning) or key in wrong or not words
                    or word_family(alternative["term"]) == lemma
                    or max(len(words), len(meaning_words)) > min(len(words), len(meaning_words)) * 2 + 3
                    or len(words & meaning_words) * 2 >= min(len(words), len(meaning_words))):
                continue
            wrong[key] = alternative
            if len(wrong) == 3:
                break
        require(len(wrong) == 3, f"Missing distinct Word distractors: {card['id']}")
        attributions = [(meaning, f"Giáo trình giải nghĩa mục từ này là “{meaning}”.")]
        attributions.extend((w["meaningVi"], f"Trong giáo trình, nghĩa này đi với “{w['term']}”.")
                            for w in wrong.values())
        rng.shuffle(attributions)
        options = [{"id": chr(65 + j), "text": value} for j, (value, _) in enumerate(attributions)]
        key = next(o["id"] for o in options if o["text"] == meaning)
        ident = f"study-word-{card['id']}"
        family = f"study-word-{sha256(lemma.encode('utf-8')).hexdigest()[:20]}"
        questions.append({"id": ident, "revision": 1, "skill": skill, "family": family, "nodeIds": [node],
                          "status": "study", "pool": "topic-test" if i < test_count else "practice",
                          "type": "lexical-recall",
                          "stem": f"Trong giáo trình, cách hiểu nào phù hợp với “{card['term']}”?",
                          "options": options})
        answers[ident] = {"answerId": key, "rationale": {o["id"]: pair[1] for o, pair in zip(options, attributions)},
                          "correctReasonVi": f"“{card['term']}” ứng với cách hiểu “{meaning}”.",
                          "ruleVi": "Đối chiếu nghĩa của toàn bộ cụm trong đúng mục từ.",
                          "recognitionTipVi": "Xem cả cụm và ngữ cảnh ví dụ để phân biệt mục từ.",
                          "evidence": source}
    return questions, answers


def export_study_exercises(root, curriculum, vocabulary_nodes):
    library = read(Path("content/manifest.json"))
    extras = read(Path("content/editorial/study-extras.json"))
    by_code = {node["code"]: node["id"] for node in curriculum if node["code"]}
    rewrites = {ident: edit for ident, edit in editorial().items() if edit.get("candidateFamily")}
    completed_banks = extras.get("completedBanks", {})
    skills = []
    files = []
    prompts = set()
    families = set()
    word_buckets = {node: bucket for bucket in library["buckets"] if bucket["kind"] == "vocabulary"
                    for node in bucket["sourceNodeIds"]}
    word_skills = {bucket["id"] for bucket in word_buckets.values()}
    word_supplements = {}

    legacy = {}

    def publish(skill, questions, answers, stimuli):
        replace_meaning(skill["id"], questions, answers, legacy)
        # Edited banks are authored directly in public/study. Keep their original
        # grading keys available for attempts started on the previous revision.
        topic = skill['id']
        archive = f'answers/archive-{topic}.json'
        if (root / archive).exists():
            revised = read(root / f'questions/{topic}.json')
            previous = {q['id']: q['pool'] for q in questions}
            require(previous == {q['id']: q['pool'] for q in revised['questions']},
                    f"Topic membership changed for {topic}")
            questions, stimuli = revised['questions'], revised['stimuli']
            answers = read(root / f'answers/{topic}.json')
            files.append(archive)
        counts = Counter(question["pool"] for question in questions)
        if not questions:
            return
        stimulus_pools = {}
        for question in questions:
            answer = answers[question["id"]]
            choices = {option["id"] for option in question["options"]}
            prompt = normalized(question["stem"])
            if question.get('stimulusId'):
                stimulus = stimuli[question['stimulusId']]
                prompt += ' ' + str(stimulus.get('documents') or stimulus.get('audio') or stimulus['id'])
            require(prompt not in prompts and question["family"] not in families,
                    f"Repeated public example: {question['id']}")
            require(choices == set(answer["rationale"]) and answer["answerId"] in choices
                    and len(choices) == len({normalized(option["text"]) for option in question["options"]})
                    and all(reason.strip() for reason in answer["rationale"].values()),
                    f"Incomplete public answer: {question['id']}")
            require(not question.get("stimulusId") or question["stimulusId"] in stimuli,
                    f"Missing public stimulus: {question['id']}")
            stimulus_id = question.get("stimulusId")
            if stimulus_id and stimuli[stimulus_id].get("audio"):
                pool = question["pool"]
                require(stimulus_pools.setdefault(stimulus_id, pool) == pool,
                        f"Listening stimulus is split across study pools: {stimulus_id}")
            prompts.add(prompt)
            families.add(question["family"])
        for stimulus_id in stimuli:
            if not stimuli[stimulus_id].get("audio"):
                continue
            audio = stimuli[stimulus_id]["audio"]
            path = Path(audio.removeprefix("study/"))
            require(audio.startswith("study/audio/") and not path.is_absolute() and ".." not in path.parts
                    and (root / path).is_file(), f"Missing or invalid audio for {stimulus_id}")
            files.append(path.as_posix())
        skill_id = skill["id"]
        preserve_guides(root, skill_id, questions, answers)
        for kind, pack in (
            ("questions", {"questions": questions, "stimuli": stimuli}), ("answers", answers),
        ):
            path = f"{kind}/{skill_id}.json"
            write(root / path, pack)
            files.append(path)
        skills.append({**skill, "approved": 0, "target": 300, "draftPractice": 0, "draftTest": 0,
                       "studyPractice": counts["practice"], "studyCheck": counts["topic-test"],
                       "families": len(questions)})

    def supplement_pack(sample):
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
        return skill, questions, answers, sample.get("stimuli", {})

    supplements = {sample["id"]: supplement_pack(sample) for sample in extras["skills"]}
    require(len(supplements) == len(extras["skills"]), "Repeated supplementary study topic")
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
        skill = {**{key: bucket[key] for key in ("id", "title", "kind")}, "nodeIds": bucket["sourceNodeIds"]}
        supplemental = supplements.pop(bucket["id"], None)
        stimuli = {}
        if supplemental:
            extra_skill, extra_questions, extra_answers, stimuli = supplemental
            require(not (answers.keys() & extra_answers.keys()), f"Repeated study question ID: {bucket['id']}")
            skill["nodeIds"] = list(dict.fromkeys([*skill["nodeIds"], *extra_skill["nodeIds"]]))
            questions.extend(extra_questions)
            answers.update(extra_answers)
        publish(skill, questions, answers, stimuli)

    for skill, questions, answers, stimuli in supplements.values():
        if skill["id"] in word_skills:
            word_supplements[skill["id"]] = questions, answers, stimuli
        else:
            publish(skill, questions, answers, stimuli)

    if legacy:
        write(root / "answers/legacy-tense.json", legacy)
        files.append("answers/legacy-tense.json")
    decks = {node: read(root / f"vocab/{node}.json") for node in vocabulary_nodes}
    word_choices = [card for deck in decks.values() for card in deck]
    word_lemmata = set()
    for number, (node, deck) in enumerate(decks.items(), 1):
        bucket = word_buckets[node]
        heading = next(item["title"] for item in curriculum if item["id"] == node)
        title = re.sub(r"^\d+[A-Z]?\.?\s+", "", heading)
        questions, answers = vocabulary_questions(deck, word_choices, word_lemmata, bucket["id"], node,
                                                  Random(bucket["id"]))
        extra_questions, extra_answers, stimuli = word_supplements.get(bucket["id"], ([], {}, {}))
        publish({"id": bucket["id"], "kind": "vocabulary", "title": f"{number}. {title}",
                 "nodeIds": [node]}, [*questions, *extra_questions], {**answers, **extra_answers}, stimuli)

    return skills, files


def export_vocabulary_index(root, nodes):
    path = "vocab-index.json"
    write(root / path, {node: [card["id"] for card in read(root / f"vocab/{node}.json")] for node in nodes})
    return path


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
    enrich(groups, blocks)
    files = sorted({card["audio"].removeprefix("study/") for group in groups.values() for card in group})
    require(all((root / name).is_file() for name in files), "Run python tools/vocabulary_audio.py first")
    for node in topics:
        path = f"vocab/{node['id']}.json"
        write(root / path, groups[node["code"]])
        files.append(path)
    nodes = [node["id"] for node in topics]
    files.append(export_vocabulary_index(root, nodes))
    return nodes, len(records), files
