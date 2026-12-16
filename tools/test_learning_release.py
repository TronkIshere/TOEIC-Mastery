import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from verify_release import review_digest, verify_release


class LearningReleaseTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.workspace = Path(temporary.name)
        self.root = self.workspace / "release-source"
        self.release = self.root / "releases/learning-test"
        self.release.mkdir(parents=True)
        self.nodes = [
            ("h0001", None, "Fixture part", 1, None, 1),
            ("h0002", "h0001", "Fixture chapter", 2, "3", 2),
            ("h0003", "h0002", "Another private chapter", 3, "3.1", 3),
        ]
        curriculum = [dict(zip(("id", "parentId", "title", "level", "code", "ordinal"), node)) for node in self.nodes[:2]]
        curriculum[0].update(assessmentPolicy="container", hasLesson=False)
        curriculum[1].update(assessmentPolicy="assessment", revision=1)
        self.write(self.release / "curriculum.json", curriculum)
        self.write(self.release / "rights.json", [{
            "id": "test-right", "allowedDistribution": True, "verifiedBy": "Test fixture only", "license": "Fixture",
            "author": "Fixture", "attribution": "Fixture", "category": "original-owner-content",
        }])
        self.write(self.release / "media-manifest.json", [])
        self.lesson = [{"id": "block-1", "kind": "paragraph", "text": "Synthetic release test."}]
        self.write(self.release / "lessons/h0002.json", self.lesson)
        self.write(self.release / "lessons/h0001.json", [{"status": "draft", "text": "Must stay private."}])
        self.manifest = {"version": "learning-test", "scope": "learning", "status": "published",
                         "skills": [], "mocks": [], "vocabNodes": []}
        self.write(self.root / "manifest.json", self.manifest)
        self.approvals = [self.approval("h0002", self.lesson)]
        self.write_ledger()

    @staticmethod
    def write(path, payload):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload), encoding="utf-8")

    @staticmethod
    def approval(item_id, payload):
        return {"itemId": item_id, "revision": 1, "status": "approved", "reviewer": "Synthetic fixture only",
                "reviewedAt": "2000-01-01", "reviewerRole": "owner", "sourceRefs": ["Fixture"],
                "rightsId": "test-right", "semanticKey": item_id, "contentSha256": review_digest(payload),
                "checks": dict.fromkeys(("syntax", "semantics", "source", "rights",
                                         "option-rationale", "independence"), "pass")}

    def write_ledger(self):
        (self.root / "review-ledger.jsonl").write_text("\n".join(map(json.dumps, self.approvals)), encoding="utf-8")

    def add_question_pack(self):
        self.manifest["skills"] = [{"id": "fixture-skill", "title": "Synthetic skill", "kind": "grammar",
                                    "nodeIds": ["h0002"], "target": 300, "families": 300,
                                    "approved": 300, "draftPractice": 0, "draftTest": 0}]
        self.write(self.root / "manifest.json", self.manifest)
        self.questions = []
        self.answers = {}
        for index in range(300):
            ident = f"fixture-{index}"
            question = {"id": ident, "revision": 1, "status": "published", "type": "mcq",
                        "nodeIds": ["h0002"], "ruleIds": ["test-rule"],
                        "difficulty": "standard", "difficultyVerified": True, "family": ident, "skill": "fixture-skill",
                        "pool": "practice" if index < 200 else "topic-test", "stem": f"Synthetic item {index}",
                        "options": [{"id": "a", "text": "Fixture A"}, {"id": "b", "text": "Fixture B"}]}
            answer = {"answerId": "a", "rationale": {"a": "Fixture A.", "b": "Fixture B."},
                      **dict.fromkeys(("correctReasonVi", "ruleVi", "recognitionTipVi",
                                       "evidence", "sentenceTranslationVi"), "Test fixture.")}
            self.questions.append(question)
            self.answers[ident] = answer
            self.approvals.append(self.approval(ident, [question, answer, None]))
        self.write_pack()
        self.write_ledger()

    def write_pack(self, stimuli=None):
        self.write(self.release / "questions/fixture-skill.json", {"questions": self.questions, "stimuli": stimuli or {}})
        self.write(self.release / "answers/fixture-skill.json", self.answers)

    def verify(self, publish=False):
        with contextlib.chdir(self.workspace), contextlib.redirect_stdout(io.StringIO()):
            verify_release(self.root, {"fixture-skill", "another-private-skill"}, self.nodes, publish=publish)

    def test_publishes_only_approved_learning_files_without_mocks(self):
        self.verify(publish=True)
        output = self.workspace / "public/content"
        self.assertTrue((output / "releases/learning-test/lessons/h0002.json").is_file())
        self.assertFalse((output / "releases/learning-test/lessons/h0001.json").exists())
        self.assertFalse((output / "review-ledger.jsonl").exists())
        self.assertFalse((output / "releases/learning-test/mocks").exists())

    def test_rejects_edited_lesson_and_missing_ancestor(self):
        lesson_path = self.release / "lessons/h0002.json"
        self.write(lesson_path, [{**self.lesson[0], "text": "Unapproved replacement."}])
        with self.assertRaisesRegex(ValueError, "approved lesson content"):
            self.verify()
        self.write(lesson_path, self.lesson)
        curriculum_path = self.release / "curriculum.json"
        children = json.loads(curriculum_path.read_text(encoding="utf-8"))[1:]
        self.write(curriculum_path, children)
        with self.assertRaisesRegex(ValueError, "lacks a parent"):
            self.verify()

    def test_lesson_guide_stays_locked_until_separately_reviewed(self):
        guide = {"id": "guide-h0002", "kind": "guide", "status": "published", "sourceNodeId": "h0002",
                 "sourceBlockId": "block-1", "ruleId": "rule-block-1", "related": [],
                 "goal": "Identify the action.",
                 "examples": [{"en": "The door opened.", "vi": "Cửa đã mở."},
                              {"en": "The clerk opened the door.", "vi": "Nhân viên đã mở cửa."}],
                 "trap": {"text": "The same subject appears twice.", "why": "The second subject is the clerk."}}
        for changes, message in [
            ({}, None),
            ({"status": "draft"}, "approved lesson content"),
            ({"sourceBlockId": "wrong"}, "approved lesson content"),
            ({"audio": {"path": "media/fixture.mp3", "transcript": []}}, "Unapproved lesson audio"),
        ]:
            with self.subTest(changes=changes):
                lesson = [*self.lesson, {**guide, **changes}]
                self.write(self.release / "lessons/h0002.json", lesson)
                self.approvals = [self.approval("h0002", lesson)]
                self.write_ledger()
                if message:
                    with self.assertRaisesRegex(ValueError, message):
                        self.verify()
                else:
                    self.verify()

    def test_learning_scope_does_not_allow_mock_entries(self):
        self.manifest["mocks"] = [{"id": "mock-01", "ready": False}]
        self.write(self.root / "manifest.json", self.manifest)
        with self.assertRaisesRegex(ValueError, "cannot include mock exams"):
            self.verify()

    def test_checks_question_thresholds_content_and_extra_stimuli(self):
        self.add_question_pack()
        self.verify()
        self.write_pack({"stray": {"status": "draft"}})
        with self.assertRaisesRegex(ValueError, "material outside"):
            self.verify()
        item = self.questions.pop()
        key = self.answers.pop(item["id"])
        self.manifest["skills"][0]["approved"] = 299
        self.write(self.root / "manifest.json", self.manifest)
        self.write_pack()
        with self.assertRaisesRegex(ValueError, "at least 200"):
            self.verify()
        self.questions.append(item)
        self.answers[item["id"]] = {**key, "evidence": "Changed without a new approval."}
        self.manifest["skills"][0]["approved"] = 300
        self.write(self.root / "manifest.json", self.manifest)
        self.write_pack()
        with self.assertRaisesRegex(ValueError, "changed after approval"):
            self.verify()

    def test_reading_evidence_must_match_each_cited_document(self):
        self.add_question_pack()
        question = self.questions[0]
        question.update(part=7, stimulusId="fixture-two-documents")
        stimulus = {"id": "fixture-two-documents", "documents": [
            {"id": "A", "title": "Booking", "text": "The visitor chose counter B."},
            {"id": "B", "title": "Notice", "text": "Bring the receipt."},
        ]}
        answer = self.answers[question["id"]]
        answer["documentEvidence"] = {"A": ["chose counter B"], "B": ["Bring the receipt"]}
        self.approvals[1] = self.approval(question["id"], [question, answer, stimulus])
        self.write_ledger()
        self.write_pack({stimulus["id"]: stimulus})
        self.verify()
        answer["documentEvidence"] = {"A": ["Bring the receipt"]}
        self.approvals[1] = self.approval(question["id"], [question, answer, stimulus])
        self.write_ledger()
        self.write_pack({stimulus["id"]: stimulus})
        with self.assertRaisesRegex(ValueError, "outside its cited document"):
            self.verify()
