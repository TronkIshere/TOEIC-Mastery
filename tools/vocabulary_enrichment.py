"""Extend the Word flashcards without changing their identifiers or source text."""

from collections import defaultdict
from pathlib import Path
import re
import sys

from vocabulary_audio import CACHE, filename, spoken_text, transcribe


ROOT = Path(__file__).parent / "vocabulary"
LABELS = {
    "n": "Danh từ", "v": "Động từ", "adj": "Tính từ", "adv": "Trạng từ",
    "V3": "Phân từ quá khứ", "np": "Cụm danh từ", "vp": "Cụm động từ",
    "prep": "Giới từ", "pp": "Cụm giới từ", "ap": "Cụm tính từ", "advp": "Cụm trạng từ",
    "pattern": "Mẫu câu", "abbr": "Viết tắt", "idiom": "Thành ngữ", "link": "Từ nối",
    "prefix": "Tiền tố", "suffix": "Hậu tố", "root": "Gốc từ", "usage": "Cấu tạo từ",
    "modal": "Động từ khuyết thiếu", "quantity": "Từ chỉ lượng", "pron": "Đại từ", "ing": "Dạng V-ing",
    "read": "Khái niệm đọc hiểu", "listen": "Khái niệm nghe", "phrase": "Cụm từ",
}

# Chapters 15–29 are primarily nominal. Tag exceptions by usage in the source example.
VERBS = set("""
shortlist adjourn convene designate delegate oversee streamline facilitate retrieve archive
enforce authorize execute reconcile replenish exchange dispatch expedite reroute consolidate
endorse showcase redeem accommodate resolve rectify apologize reimburse compensate unsubscribe
escalate waive troubleshoot assure manufacture recycle standardize reschedule enroll commemorate
commence remodel vacate restore upload download digitize evacuate cater dine
""".split())
ADJECTIVES = set("""
prospective eligible mandatory administrative confidential binding statutory mutual exempt liable
compliant outstanding overdue budgetary defective competitive fragile perishable temperature-controlled
complimentary exclusive introductory courteous prompt accessible malfunctioning sustainable
nonrefundable municipal audiovisual instructional janitorial adjacent spacious restricted wireless
scalable reliable obsolete occupational ergonomic hazardous flammable contagious
""".split())

# Zero-based indices within the ordered 32E rows distinguish meanings of the same word.
VERB_SENSES = {
    0,1,2,3,5,7,9,11,13,14,15,17,18,19,20,21,23,24,25,27,28,29,30,31,32,33,34,35,36,37,39,
    41,42,43,45,47,48,51,56,58,63,65,67,68,71,73,74,77,79,91,97,98,99,100,101,102,103,
    104,105,106,107,108,109,114,127,129,130,131,132,135,137,141,143,146,147,148,150,152,
    154,155,156,157,159,169,177,189,191,196,199,205,209,213,214,216,219,234,239,241,247,
    248,249,250,251,252,255,256,258,260,261,262,263,264,266,267,268,269,270,271,272,273,
    274,275,276,277,304,305,306,307,308,310,311,312,313,314,315,
}
ADJ_SENSES = {38,85,133,179,194,227,236,279,280,282,283,284,286,289,290,291,294,296,297,299}
EXTRA_EXAMPLES = {
    "Email thread": "The last message moves our meeting from ten to eleven.",
    "Attachment vs body": "The email confirms Plan B. The attached chart lists its monthly fee.",
    "Matching keys": "Order A17 contains two items. Only the second item was returned.",
    "Superseded information": "Please disregard the earlier schedule and use the revised one.",
    "Multiple constraints": "I need an evening class that costs less than fifty dollars.",
    "NOT / EXCEPT": "All departments except Accounting will move to the fourth floor.",
    "Purpose of a detail": "Please register by Friday so we can order enough lunches.",
    "Implied action": "I lost my receipt. Could you issue a duplicate for my expense claim?",
    "Time management": "I will review the question first and then locate the relevant paragraph.",
    "Recovery after missed detail": "I missed the date, but I heard that the venue had changed.",
}
VERB_PHRASES = {
    0,3,4,5,8,11,12,13,16,21,23,24,25,30,36,38,39,41,43,47,52,57,77,78,79,95,102,
    103,106,109,128,132,134,136,137,138,139,140,141,142,143,
}
CONTRAST_TAGS = (
    "modal adj/adv/vp adv V3 adj modal/adj modal/adj modal/vp vp modal/adj adj ing "
    "V3 V3 V3 V3/pp adv link prep quantity quantity quantity quantity pron/quantity "
    "quantity quantity quantity adv prep/quantity ap ap link link pp pp pp pp pp pp "
    "adv adv v/vp adj v pron adj/adv link link vp vp vp link adv adj adj v V3"
).split()


def part_of_speech(code, i, card):
    term = card["term"]
    if code in ("32B", "32N"):
        label = re.search(r"\(([^)]+)\)$", term)
        return label[1] if label else ("pp" if term == "on display" else "np")
    if code == "30":
        return "adv" if i < 20 else "adj"
    if code == "31":
        return "vp"
    if code == "32":
        return "ap" if term == "subject to" else "pp"
    if code == "32C":
        if i in (22,29,31,32):
            return "np"
        if i == 49:
            return "ap"
        if i in range(12,24) or i in (34,48,50,56) or i >= 153:
            return "advp" if i == 16 else "pp"
        return "vp"
    if code == "32E":
        if i in (110,111):
            return "vp"
        if i in (93,287,295):
            return "n/adj"
        if i in (207,217):
            return "n/v"
        if i == 293:
            return "adj/v"
        return "v" if i in VERB_SENSES else "adj" if i in ADJ_SENSES else "n"
    if code == "32F":
        if i in (38,44,48,53,54,55,57,58,60,64):
            return "n"
        if i == 45:
            return "n/v"
        return "adj" if i in (39,61) or i>=67 else "v"
    if code == "32H":
        if i in (0,5):
            return "n"
        if i in (3,12):
            return "adv"
        return "adj" if i < 14 or i in (16,18,27,28) else "adj/n"
    if code == "32I":
        return "idiom"
    if code == "32J":
        if i < 34:
            return "prefix"
        if i < 59:
            return "root"
        return "suffix" if 60 <= i < 68 else "usage"
    if code == "32K":
        if i >= 74 or i in (23,24):
            return "abbr"
        if i in (0,1,2,5,6,7,12,29,30,32,33,34,35,36,38,41,65,67):
            return "pp"
        if i in (22,27,46,63,66,68,69,70,71,72):
            return "np"
        if i in (25,26,28,42,43,44,45,48,64,73):
            return "adj" if " " not in term else "ap"
        if i in (31,37,39):
            return "link"
        return "vp" if i==47 or 49<=i<=62 else "pattern"
    if code == "32L":
        if i in (6,83):
            return "ap" if i==6 else "pp"
        return "vp" if i in VERB_PHRASES else "np"
    if code == "32M":
        return "v" if i<20 else "n" if i<30 else "adj" if i<38 else "adv"
    if code == "40G":
        return "link" if i<36 else "pattern"
    if code == "40H":
        return CONTRAST_TAGS[i]
    if code == "40J":
        if 1 <= i <= 14:
            return ["link","prep","quantity","quantity","quantity","quantity","link",
                    "adv","adv","V3","V3","ap","adj","adj"][i-1]
        if 20 <= i <= 23:
            return "pron"
        return "read"
    if code == "40K":
        return "listen"
    if code == "25" and term == "delegate":
        return "n"
    if term in ("wholesale","retail"):
        return "n/adj"
    if term == "opt out":
        return "vp"
    if term in VERBS:
        return "v"
    if term in ADJECTIVES:
        return "adj"
    return "np" if " " in term else "n"


def family_lookup(blocks):
    lookup = {}
    for block in blocks:
        if block.get("kind") != "table" or block["rows"][0][:4] != ["V","N","Adj","Adv"]:
            continue
        for row in block["rows"][1:]:
            family = {}
            for label, cell in zip(("v","n","adj","adv"), row):
                if cell.strip() not in ("—","-",""):
                    family[LABELS[label]] = cell
            for forms in family.values():
                for word in re.split(r"[,/;]", forms):
                    lookup.setdefault(word.strip().casefold(), family)
    return lookup


def enrich(groups, blocks):
    sys.path.insert(0, str(CACHE))
    from piper.phonemize_espeak import EspeakPhonemizer
    phonemizer = EspeakPhonemizer()
    ipa = {}
    families = family_lookup(blocks)
    examples = (ROOT / "32D.txt").read_text(encoding="utf8").splitlines()
    if len(examples) != len(groups["32D"]) or len(groups["32E"]) != 318:
        raise ValueError("Reconcile Word 32D/32E rows before exporting")
    phrases = defaultdict(list)
    for code, cards in groups.items():
        for i, card in enumerate(cards):
            term = card["term"]
            if code == "32D":
                tag, sentence = examples[i].split(" ",1)
                card["example"] = sentence.replace("@", term)
                tag = {"N":"np", "V":"vp", "P":"pp"}[tag]
                if i in (89,189):
                    tag = "ap"
                card["exampleSource"] = "supplement"
            else:
                tag = part_of_speech(code, i, card)
            card["partOfSpeech"] = " / ".join(LABELS[t] for t in tag.split("/"))
            if term in EXTRA_EXAMPLES:
                card["example"] = EXTRA_EXAMPLES[term] + " — " + card["example"]
                card["exampleSource"] = "supplement"
            if code == "32F":
                # These Word tables store the collocations before the Vietnamese contrast note.
                card["meaningVi"], card["example"] = card["example"], card["meaningVi"]
            spoken = spoken_text(card)
            if spoken not in ipa:
                ipa[spoken] = transcribe(phonemizer, spoken)
            card.update(spokenText=spoken, ipa=ipa[spoken], audio="study/audio/vocab/"+filename(spoken))
            if code in ("32D","32L","32F","32B","32N","32E") or code.isdigit() and int(code) < 30:
                candidates = [term] if code in ("32D","32L") else card["example"].split(";")
                for phrase in candidates:
                    phrase = phrase.strip()
                    if not phrase.isascii() or not 2 <= len(phrase.split()) <= 7:
                        continue
                    for word in phrase.casefold().split():
                        if len(word)>=4:
                            phrases[word].append(phrase)
    for code, cards in groups.items():
        for card in cards:
            word = card["term"].split(" — ")[0].split(" (")[0].casefold()
            if code in ("32J","40J","40K"):
                continue
            related = word if word in families else None
            if not related and code in {"31","32B","32C","32D","32L","32N"}:
                related = next((token for token in word.split() if len(token) >= 4 and token in families), None)
            if related:
                card["wordFamily"] = families[related]
                if related != word:
                    card["familyHead"] = related
            if word in phrases and code != "32E":
                extra = [x for x in dict.fromkeys(phrases[word]) if x not in card["example"]]
                if extra:
                    card["collocations"] = extra[:4]
