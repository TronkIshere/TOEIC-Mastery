"""Gather English context only from the public study channel and translate it locally."""

import argparse
import json
import re
import sys
from pathlib import Path

STUDY = Path("public/study")
CACHE = Path(".editorial-cache")
OUT = CACHE / "study-translations.jsonl"
VI = re.compile(r"[ăđơưâêôàáãèéíìóòõùúýỳạ-ỹ]", re.I)
BLANK = re.compile(r"_{2,}|\[[123]\]")
QUOTE = re.compile("“([^”]+)”")


def read(path):
    return json.loads(path.read_bytes())


def is_english(text):
    return bool(text and not VI.search(text.replace("é","e"))
                and re.search('[a-zA-Z]', text))


def complete(text, answer):
    return " ".join(BLANK.sub("" if answer == "Ø" else answer, text).split())


def sentences(text):
    text = text.strip(" \n“”").replace("’", "'").replace("“",'"').replace("”",'"')
    text = re.sub(r"\b([ap])\.m\.",r"\1m",text)
    text = re.sub(r"\b(Mr|Ms|Mrs|Dr)\.", r"\1", text)
    return [x.strip() for x in re.split(r'(?<=[.?!])\s+(?=[A-Z])', text) if x.strip()]


def transcript_lines(a):
    raw = a.get("transcript", [])
    if isinstance(raw, str):
        return [{"speaker": line.split(": ",1)[0], "text": line.split(": ",1)[1]}
                for line in raw.splitlines() if line]
    return raw


def translation_plan(q, a, ans):
    """Return exact glosses plus the English spans that actually need translation."""
    k, stem = q["skill"], q["stem"].replace("\r\n","\n")
    ev = a["evidence"].strip()
    quotes = QUOTE.findall(stem)
    first = stem.split('\n')[0].strip('“” ')
    last = stem.split('\n')[-1].strip('“” ')
    result = []

    def add(text, label=""):
        text = " ".join(text.split()).strip(" “”")
        if is_english(text) and text not in [x[1] for x in result]:
            result.append((label,text,False))

    def gloss(vi):
        if vi:
            result.append(("",vi.strip(),True))

    if k == "word-family" and stem.startswith("Which ") and " is recorded in the same word family" in stem:
        pos = {"verb":"Động từ","noun":"Danh từ","adjective":"Tính từ","adverb":"Trạng từ"}[stem.split()[1]]
        gloss(f"{pos} nào cùng họ với “{quotes[0]}” theo bảng từ vựng?\nNghĩa của họ từ · {ev.split(' · ')[-1]}")
    elif k == "word-family" and stem.startswith("Complete “") and quotes:
        phrase = complete(quotes[0],ans)
        add(phrase, phrase)
    elif a.get('sentenceTranslationVi') and not a.get("explanationSource"):
        gloss(a["sentenceTranslationVi"])
    elif q["type"] == "lexical-recall":
        word = quotes[0] if quotes else stem
        if k=="vocab-32f":
            for phrase in ans.split(";"):
                add(phrase, phrase.strip())
            if VI.search(ev):
                gloss(ev)
        else:
            gloss(f"{word} — {ans}")
        if k!="vocab-32f" and len(ev.split()) >= 5 and ev not in word and "→" not in ev:
            add(ev,"Cách dùng")
    elif k.startswith("tense-"):
        if '\n' in stem:
            add(first)
        if BLANK.search(last) and is_english(last):
            add(complete(last, ans))
        elif is_english(ans) and ans.endswith(('?', '.')):
            add(ans)
        elif quotes and any(t.endswith(('.','?')) for t in quotes):
            add(next(t for t in quotes if t.endswith(('.','?'))))
        elif ' · ' in ev:
            add(ev.split(' · ')[-1])
        elif not result:
            add(ev)
    elif k.startswith("structure-"):
        add(first)
        if ans.endswith(('.', '?')):
            add(ans, "Câu cùng mẫu")
        if not result:
            add(ev)
    elif k in {"pos-adjective","pos-noun"}:
        if quotes and VI.search(quotes[-1]):
            gloss(f"{ans} — {quotes[-1]}")
        add(ev.split(" · ")[-1], "Cụm hoàn chỉnh")
    elif k == "articles" and "indefinite article" in stem:
        add(ev)
    elif k == "countability-quantifiers" and "→" in ev:
        for item in ev.split(" → "):
            add(item)
    elif k in {"skill-40h","skill-40j","skill-40k"}:
        if a.get("transcript"):
            for line in transcript_lines(a):
                add(line["text"], line["speaker"])
            add(last,"Nhận định")
        else:
            for label, line in re.findall(r"(Đoạn trích|Đoạn 1|Đoạn 2|Nhận định)\n([^\n]+)",stem):
                add(line,label)
            if not result:
                add(ev)
    elif k.startswith("part-") and k!="part-5":
        if k=="part-1":
            add(ev)
        else:
            if k in ("part-2","part-3","part-4","part-7"):
                add(stem,"Câu hỏi")
            if a.get("transcript"):
                for line in a["transcript"]:
                    add(line["text"],line["speaker"])
            elif a.get("documentEvidence"):
                for doc, texts in sorted(a["documentEvidence"].items()):
                    for text in texts:
                        add(complete(text,ans),"Tài liệu "+doc)
            else:
                add(complete(ev,ans))
    elif k == "word-family":
        if BLANK.search(last) and is_english(last):
            add(complete(last,ans))
        elif " · " in ev and VI.search(ev.split(" · ")[-1]):
            gloss(ev.split(" · ")[-1])
        else:
            add(ans)
    elif k == "irregular-verbs" and "→" in ev:
        if quotes and VI.search(quotes[-1]):
            gloss(f"{ans} — {quotes[-1]}")
        else:
            add(ans)
    elif k == "sound-contrast":
        if " → " in ans:
            gloss(ans)
        elif quotes and VI.search(quotes[-1]):
            gloss(f"{ans} — {quotes[-1]}")
            add(ev)
        else:
            add(ev)
    elif k in {"polysemy","paraphrase"}:
        if VI.search(ans):
            gloss(f"{ev} — {ans}")
        elif quotes and VI.search(quotes[-1]):
            gloss(f"{ans} — {quotes[-1]}")
        else:
            add(ev)
            if ans.endswith(('.','?')):
                add(ans)
    elif k.startswith('vocab-') or k in {"collocations","skill-40g"}:
        if " → " in ev:
            x,y=ev.split(" → ",1)
            if VI.search(y):
                gloss(ev.replace(" → "," — ",1))
            else:
                add(x)
        elif VI.search(ans) and not quotes and len(ev.split()) < 5:
            gloss(f"{ev} — {ans}")
        else:
            add(ev)
            if is_english(ans) and len(ans.split())>6 and not result:
                add(ans)
    else:
        if k in {"subject-verb-agreement","pronouns-determiners"} and "\n" in stem:
            add(re.split(r'(?<=[.?!]) (?:Chia|Dùng|Chọn|Điền|Nhấn)', first)[0])
        if BLANK.search(last) and is_english(last):
            add(complete(last,ans))
        elif is_english(ans) and ans.endswith(('.','?')):
            add(ans)
        elif k=='ellipsis-scope' and quotes:
            add(quotes[0])
        else:
            add(ev)
        if not result:
            add(first)
    if not result:
        add(complete(ev,ans))
    if not result:
        add(complete(last,ans))
    if not result:
        for text in quotes:
            if is_english(text):
                add(complete(text,ans))
    return result


def records():
    for skill in read(STUDY / "manifest.json")["topicIds"]:
        answers=read(STUDY / f"answers/{skill}.json")
        for q in read(STUDY / f"questions/{skill}.json")["questions"]:
            a=answers[q["id"]]
            ans=next(x["text"] for x in q["options"] if x["id"]==a["answerId"])
            yield q,a,ans


def cached():
    return dict(json.loads(x) for x in OUT.read_text(encoding="utf8").splitlines() if x) if OUT.exists() else {}


def translate(texts, beam):
    sys.path.insert(0,str(CACHE / "translation-python"))
    import ctranslate2
    import sentencepiece
    model=CACHE/"translate-en_vi-1_9"
    tok=sentencepiece.SentencePieceProcessor(model_file=str(model/"sentencepiece.model"))
    engine=ctranslate2.Translator(str(model/"model"), device="cpu", compute_type="int8",
                                 inter_threads=4,intra_threads=2)
    pending=sorted(set(texts)-cached().keys(),key=lambda x:(len(x),x))
    print("New English segments",len(pending),flush=True)
    with OUT.open("a",encoding="utf8") as f:
        for start in range(0,len(pending),384):
            group=pending[start:start+384]
            batch=engine.translate_batch(tok.encode(group,out_type=str),beam_size=beam,max_batch_size=24,
                                         max_decoding_length=128,no_repeat_ngram_size=4)
            for text,res in zip(group,batch):
                vi="".join(res.hypotheses[0]).replace("▁"," ").strip()
                f.write(json.dumps([text,vi],ensure_ascii=False)+"\n")
            f.flush()
            if start%1920==0:
                print(start+len(group),flush=True)
    print("Translation cache ready.",flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--beam",type=int,default=3)
    args=p.parse_args()
    texts={t for q,a,ans in records() for _,en,fixed in translation_plan(q,a,ans) if not fixed for t in sentences(en)}
    translate(texts,args.beam)
