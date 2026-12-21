"""Build explanations from the Word-derived study packs, editorial rules and cached translations."""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import re

from study_translations import (BLANK, QUOTE, STUDY, VI, cached, read, sentences,
                                transcript_lines, translation_plan)

HERE = Path(__file__).parent


def table(filename, columns):
    rows = {}
    for line in (HERE / filename).read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        key,*fields = line.split("|")
        if key in rows or len(fields)!=columns:
            raise ValueError(line)
        rows[key] = fields
    return rows


RULES = {**table("study_rules.txt",3), **table("study_lexical_rules.txt",3)}
FRAMES = {k: v[0] for k,v in table("study_templates.txt",1).items()}
ACTIONS = read(HERE / "study_phrases.json")
# Each complement in this source list identifies one workplace action, including inflected forms.
TAILS = {p.split(" ",1)[1]: vi for p,vi in ACTIONS.items()}
assert len(TAILS) == len(ACTIONS)
VERBS = re.compile(r"\b(?:" + "|".join(
    re.escape(p[:2]) + r"\w* " + re.escape(p.split(" ",1)[1]) for p in ACTIONS
) + r")\b")
DATES = dict(zip("Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(),
                 ["thứ Hai","thứ Ba","thứ Tư","thứ Năm","thứ Sáu","thứ Bảy","Chủ nhật"]))
DAYS = re.compile(r"\b(?:"+"|".join(DATES)+r")\b")
SCHEDULE = {
    "Are we still meeting on # to @?":"Chúng ta vẫn gặp nhau vào # để @ chứ?",
    "Yes, we were supposed to meet on # to @.":"Đúng vậy, theo lịch ban đầu chúng ta gặp nhau vào # để @.",
    "The team has been waiting for permission to @ since #.":"Nhóm đã chờ được phép @ từ # đến nay.",
    "So the meeting on # is off?":"Vậy buổi gặp vào # bị hủy phải không?",
    "Can you make it on # instead?":"Bạn có thể chuyển sang # được không?",
    "I will not be back until #.":"Mãi đến # tôi mới trở lại.",
    "My first day back is #.":"Ngày đầu tiên tôi trở lại là #.",
    "I am on leave until #.":"Tôi nghỉ phép đến #.",
    "I wish I could, but I am out until #.":"Tôi cũng muốn giúp, nhưng tôi vắng mặt đến #.",
}


@lru_cache(maxsize=1)
def machine():
    return cached()


@lru_cache(maxsize=None)
def translate(en):
    slots = [TAILS[x.split(" ",1)[1]] for x in VERBS.findall(en)]
    frame = VERBS.sub("@",en)
    date = DAYS.search(frame)
    scheduled = DAYS.sub("#",frame)
    if en in FRAMES:
        vi = FRAMES[en]
    elif frame in FRAMES:
        vi = FRAMES[frame]
    elif date and scheduled in SCHEDULE:
        vi = SCHEDULE[scheduled].replace("#", DATES[date[0]])
    elif date and re.fullmatch(r"[A-Z][a-z]+ will @ on #\.",scheduled):
        vi = en.split()[0] + " sẽ @ vào " + DATES[date[0]] + "."
    elif en in ACTIONS:
        vi = ACTIONS[en]
    else:
        return machine()[en].strip()
    for slot in slots:
        vi = vi.replace("@",slot,1)
    return vi


def translated(plan):
    output=[]
    for label,text,fixed in plan:
        value=text if fixed else " ".join(translate(x) for x in sentences(text))
        if not fixed and value:
            value=value[0].upper()+value[1:]
        if value and value not in output:
            if label=="Speaker":
                label="Thông báo"
            output.append((label+" · " if label else "")+value)
    return "\n".join(output)


def rule_key(q, a, ans):
    k=q["skill"]
    stem=q["stem"].lower()
    if k=="tense-present-simple":
        if "not " in ans or "n't" in ans:
            if re.search(r"\b(?:do|does)(?:n't| not)\b", ans.lower()):
                return "present-negative"
        if re.search(r"\b(?:do|does)\b", ans.lower()) and "?" in stem:
            return "present-do"
    if k=="subject-verb-agreement":
        if "both of" in stem or "one of" in stem:
            return "sva-both"
        if "number of" in stem:
            return "sva-number"
    if k=="articles":
        if ans=="Ø":
            return "zero"
        if ans.lower() in ("a","an"):
            return "indefinite"
    if k=="countability-quantifiers" and ans in ("number","amount"):
        return "quant-number"
    if k=="pronouns-determiners":
        if ans.endswith(("self","selves")):
            return "reflexive"
        if ans in "your my our his their her its mine yours ours theirs".split() and "tân ngữ" not in a["ruleVi"]:
            return "possessive"
    if k=="causative" and re.search(r"\b(made|let|makes|make)\b",stem):
        return "make-let"
    if k=="verb-pattern-meaning" and ("stopped" in stem or "break specifically" in stem):
        return "stop-purpose"
    if k=="relative-clauses" and ans=="whose":
        return "relative-owner"
    if k=="noun-clauses":
        if "said" in stem or "reported" in stem or "thuật lại" in stem:
            return "reported"
        if ans=="that":
            return "noun-that"
    if k=="conjunctions" and ans=="whether":
        return "whether"
    if k=="prepositions":
        if ans=="by":
            return "by-until"
        if "responsible" in stem:
            return "fixed-for"
    if k=="conditionals":
        if "would have" in stem:
            return "third"
        if "would " in stem:
            return "second"
    if k=="modals" and ("optional" in stem or "need not" in ans):
        return "optional"
    if k=="comparison":
        if ans=="less":
            return "less"
        if ans=="most":
            return "superlative"
    if k=="inversion-emphasis" and stem.startswith("it was"):
        return "cleft"
    if k=="nonfinite-advanced" and "be chosen" in ans:
        return "passive-inf"
    if k=="ellipsis-scope" and "not all" in stem:
        return "scope"
    if k in ("skill-40h","skill-40j","skill-40k") and q["type"]!="lexical-recall":
        if ans.startswith("Chưa đủ"):
            return "unknown"
        if ans.startswith("Mâu thuẫn"):
            return "contradicted"
        if ans.startswith(("Có căn cứ","Được đoạn")):
            return "supported"
    if k in ("part-2","part-3","part-4","part-7"):
        if "who " in stem[:5] or "whom " in stem[:6] or stem.startswith("according to the roster, who"):
            return "who"
        if stem.startswith(("when ","on which day ")):
            return "time"
        if stem.startswith("where "):
            return "place"
        if stem.startswith("why did the speakers"):
            return "reason"
        if stem.startswith("how ") and ("contact" in stem or "report an absence" in stem):
            return "channel"
        if "bring" in stem or "should be brought" in stem:
            return "bring"
    if k in ("part-5","part-6"):
        if ans=="who":
            return "relative-clauses"
        if ans in ("additional","personal"):
            return "pos-adjective"
        if ans in ("personally","briefly","carefully"):
            return "pos-adverb"
        if ans=="whether":
            return "whether"
        if ans.startswith("to "):
            return "verb-infinitive"
        if ans=="permission":
            return "pos-noun"
        if ans=="seeing":
            return "prepositional-gerund"
    return k


def short(text):
    return text.split("\n")[0].strip().rstrip(".")


def vocabulary_pair(q,a,ans):
    """Use only contrasts visible in this item, never another assessment prompt or key."""
    term = QUOTE.findall(q["stem"])
    for option in q["options"]:
        if option["id"]==a["answerId"]:
            continue
        other=option["text"]
        reason=a["rationale"][option["id"]]
        if q["type"]=="lexical-recall" or q["skill"]=="vocab-32i":
            matched=re.search(r'(?:đi với|phù hợp với|ứng với) “([^”]+)”',reason)
            if matched and term and len(ans)+len(other)<180:
                return f"“{term[0]}” ({short(ans)}) ↔ “{matched[1]}” ({short(other)})."
        if " → " in a["evidence"] and a["evidence"].startswith(ans+" → "):
            meaning=short(a["evidence"].split(" → ",1)[1])
            m=re.match(r'“([^”]+)” (?:chỉ|là|diễn đạt) (.+)',reason)
            if m and m[1]==other and len(m[2])<166:
                return f"“{ans}” ({meaning}) ↔ “{other}” ({short(m[2])})."
        if re.search(r'“[^”]+” diễn đạt “[^”]+”', reason) and term and VI.search(term[0]):
            other_meaning=QUOTE.findall(reason)[1]
            return f"“{ans}” ({term[0]}) ↔ “{other}” ({other_meaning})."
    return ""


def guide(q,a,ans):
    k=q["skill"]
    key=rule_key(q,a,ans)
    code,tip,example=RULES[key]
    if k.startswith(("skill-","part-")) and key!=k:
        code=RULES[k][0].split("_")[0]+"_"+code
    stem=q["stem"]
    ev=a["evidence"]
    quoted=QUOTE.findall(stem)
    if k.startswith("tense-"):
        if ans.endswith("?"):
            code+="_QUESTION"
            tip="Xác định trợ động từ cần đảo lên trước chủ ngữ. "+tip
        elif not BLANK.search(stem) and VI.search(ans):
            code+="_MEANING"
            tip="So sánh thời điểm trong tình huống với mốc quy chiếu. "+tip
        elif "n't" in ans or " not " in ans:
            code+="_NEGATIVE"
            tip="Tìm vị trí của not trong cụm động từ. "+tip
    if k.startswith("structure-"):
        if "cùng mẫu" in stem:
            tip="So sánh khung câu sau khi bỏ các thành phần tùy chọn. "+tip
            code+="_MATCH"
        elif len(quoted)>1:
            tip=f"Thử thay “{quoted[1]}” bằng một cụm cùng chức năng. "+tip
            code+="_ROLE"
    if k=="irregular-verbs" and "→" in ev:
        forms=ev.split(" · ")[-1].split(" → ")
        if len(forms)==3:
            labels = ("V1","V2","V3")
            col=2 if "past participle" in stem else 0 if "base verb" in stem else 1
            code+="_"+labels[col]
            tip=f"Đề yêu cầu {labels[col]}. Đối chiếu ba dạng của “{forms[0]}” và lưu ý các dạng có thể trùng nhau."
            example=f"did + {forms[0]} (nguyên mẫu) ↔ {forms[1]} (quá khứ đơn) ↔ have/has + {forms[2]} (hiện tại hoàn thành)."
    if k=="word-family" and quoted:
        forms=[(opt["text"],a["rationale"][opt["id"]]) for opt in q["options"] if opt["id"]!=a["answerId"]]
        for form,reason in forms:
            m=re.search(r"Đây là (danh từ|tính từ|trạng từ|động từ) của họ ",reason)
            target = re.search(r"cột (danh từ|tính từ|trạng từ|động từ)", a["rationale"][a["answerId"]])
            if m and target and m[1]!=target[1]:
                example=f"“{ans}” ({target[1]}) ↔ “{form}” ({m[1]}). Cùng gốc từ nhưng đảm nhiệm hai chức năng khác nhau."
                tip=f"Đối chiếu “{quoted[-1]}” với “{form}” ({m[1]}) và kiểm tra cột từ loại được hỏi."
                break
    if k.startswith("vocab-") or k in ("polysemy","collocations","paraphrase","skill-40g"):
        contrast=vocabulary_pair(q,a,ans)
        if contrast:
            example=contrast
        if q["type"]=="lexical-recall" and quoted:
            tip=f"Đọc trọn mục “{quoted[0]}”. "+tip
        elif BLANK.search(stem):
            context=next((line for line in reversed(stem.splitlines()) if BLANK.search(line)), "")
            left, right = BLANK.split(context,1)
            if not VI.search(context) and len(left.split())+len(right.split())>2:
                window=" ".join([*left.split()[-3:],"…",*right.split()[:3]]).strip()
                tip=f"Xét cụm “{window}”. "+tip
    if k=="sound-contrast" and "→" in ans and " / " in ev:
        contrasts=ev.split(";")[0].split(" / ")
        values=ans.split(" → ")
        if len(contrasts)==len(values):
            example=" ↔ ".join(f"“{x}” ({y})" for x,y in zip(contrasts,values))+"."
    if k=="sound-contrast" and quoted and BLANK.search(quoted[0]):
        tip=f"Đọc cụm “{BLANK.sub('…', quoted[0])}”. "+tip
    if k in ("skill-40h","skill-40j","skill-40k") and key!=k:
        tip=RULES[k][1]+" "+tip
    if k in ("verb-gerund","verb-infinitive","verb-object-infinitive","verb-bare","prepositional-gerund") and BLANK.search(stem):
        prefix=BLANK.split(stem)[0].strip()
        tip=f"Xem phần ngay trước chỗ trống “{prefix}”. "+tip
    if k in ("part-5","part-6"):
        code+="_"+("TEXT" if k=="part-6" else "FORM")
    return code,tip,example


def enrich(q,a):
    if a.get("revision") == q["revision"]:
        return
    if q["skill"].startswith("tense-") and a.get("errorCode", "").endswith("_CONTEXT"):
        return
    ans=next(o["text"] for o in q["options"] if o["id"]==a["answerId"])
    plan=translation_plan(q,a,ans)
    if not plan:
        raise ValueError(f"Missing context for {q['id']}")
    translated_text=translated(plan)
    code,tip,example=guide(q,a,ans)
    a["sentenceTranslationVi"]=translated_text
    a.setdefault("errorCode",code)
    if a.get("transcript"):
        a["transcript"]=transcript_lines(a)
    if not a.get("recognitionTipVi") or a["recognitionTipVi"].startswith(("Đối chiếu thông tin được trích","Xem cả cụm và ngữ cảnh ví dụ")):
        a["recognitionTipVi"]=tip
    a["contrastVi"]=example
    if not all(fixed or all(x in FRAMES for x in sentences(text)) for _,text,fixed in plan):
        a["explanationSource"]="assisted"
    else:
        a.pop("explanationSource",None)


def preserve_guides(root,skill,questions,answers):
    """Carry forward only explanations whose question, answer and evidence are unchanged."""
    qpath,apath=root/f"questions/{skill}.json",root/f"answers/{skill}.json"
    if not apath.exists() or not qpath.exists():
        return
    prior=read(apath)
    previous={q["id"]:q for q in read(qpath)["questions"]}
    for q in questions:
        key=q["id"]
        old=prior.get(key,{})
        a=answers[key]
        if isinstance(a.get("transcript"),str):
            a["transcript"]=transcript_lines(a)
        if not old.get("contrastVi") or previous.get(key)!=q:
            continue
        if any(old.get(field)!=a.get(field) for field in
               ("answerId","evidence","rationale","transcript","ruleVi","documentEvidence","correctReasonVi")):
            continue
        for field in ("sentenceTranslationVi","errorCode","recognitionTipVi","contrastVi","explanationSource"):
            if field in old and (field=="recognitionTipVi" or not a.get(field)):
                a[field]=old[field]


def main():
    from content_pipeline import write
    index=read(STUDY/"files.json")
    skills=read(STUDY/"manifest.json")["topicIds"]
    updates={}
    for skill in skills:
        name=f"answers/{skill}.json"
        answers=read(STUDY/name)
        questions=read(STUDY/f"questions/{skill}.json")["questions"]
        for q in questions:
            enrich(q,answers[q["id"]])
        updates[name]=answers
    for name,answers in updates.items():
        path=STUDY/name
        write(path,answers)
        index[name]=sha256(path.read_bytes()).hexdigest()
    write(STUDY/"files.json",index)
    print(f"Updated {len(updates)} packs with {sum(map(len,updates.values()))} explanations.")


if __name__=="__main__":
    main()
