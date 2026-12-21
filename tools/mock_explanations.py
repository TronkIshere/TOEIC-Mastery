"""Classify each mock question using its existing answer and citations."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import re

from content_pipeline import read, write
from study_explanations import RULES, table

TIPS = {**RULES, **table("mock_tips.txt", 3)}
REASONS = {
    '042': 'Ứng viên chỉ rảnh sau giờ ăn trưa thứ Năm. Đối chiếu cả thứ và buổi để chọn khung D.',
    '060': 'Sofia cần học về kiểm kê vào buổi sáng và lớp phải còn chỗ. Buổi C thỏa các điều kiện này.',
    '109': 'Agree đi với to và động từ nguyên mẫu. Extend the deadline nghĩa là gia hạn đăng ký.',
    '133': 'Trạng từ independently bổ nghĩa cho record. Mỗi người tự ghi nhận xét trước khi thảo luận.',
    '134': 'Leave something unattended nghĩa là để vật không có ai trông coi. Must not cấm để hồ sơ như vậy.',
    '135': 'Be available to someone diễn tả dịch vụ dành cho ai. Mệnh đề sau customers nêu điều kiện về chi phí.',
    '137': 'Before + V-ing diễn tả thứ tự thao tác. Cần tháo phụ kiện trước khi bàn giao xe.',
    '140': 'Therefore báo hiệu hệ quả. Trình tự lắp đèn trước và lắp kệ sau giải thích lịch thi công.',
    '141': 'Because mở đầu mệnh đề nêu lý do phải chuyển địa điểm giao hàng sang cửa sau.',
    '142': 'Once mở đầu mệnh đề thời gian. Lịch mới được gửi ngay khi nhà cung cấp xác nhận ngày giao.',
    '143': 'Take turns + V-ing nghĩa là luân phiên làm việc gì. Ở đây hai người thay phiên đóng vai khách hàng.',
    '144': 'Each conversation nhắc đến hội thoại trong hoạt động theo cặp. Nhận xét của giảng viên nối tiếp hoạt động đó.',
    '145': 'Mandatory nghĩa là bắt buộc. Việc khuyến khích đăng ký vẫn cho phép nhân viên lựa chọn có tham dự hay không.',
    '146': 'Sau all cần danh từ số nhiều chỉ những người sẽ nhận thư xác nhận. Applicants chỉ người đăng ký.',
}


def grammar_key(q, a, text):
    """Use the tested construction, before clues in distractor explanations."""
    word = text.lower()
    part = q['part']
    reason = a['correctReasonVi'].lower()
    if part == 6 and ('sentence' in q['stem'].lower() or len(word.split()) > 6):
        return 'insertion'
    if word in ('which', 'who', 'whose', 'two of which'):
        return 'relative-clauses'
    if word in ('their', 'its', 'her'):
        return 'possessive'
    if word == 'themselves':
        return 'reflexive'
    if word in ('ones', 'they', 'the one', 'another', 'the other', 'you'):
        return 'pronouns-determiners'
    if word in ('each', 'few', 'neither') or (word == 'either' and 'sample' in reason):
        return 'countability-quantifiers'
    if word in ('less', 'fewer', 'shorter', 'lighter', 'steeper', 'quieter', 'more detailed',
                'most', 'as', 'twice', 'later', 'darker'):
        return 'comparison'
    if word in ('by', 'on', 'between', 'in', 'for'):
        if 'by email' in reason or '25 percent' in q['stem'] or (part == 6 and word == 'by' and q['id'].startswith('study-')):
            return 'prep'
        if (word == 'by' or (word == 'on' and 'Monday' in q['stem'])
                or (word == 'between' and re.search('midnight|eight and six|two and four|seven and eight', q['stem']))
                or (part == 6 and word in ('in', 'for'))):
            return 'prepositions'
        return 'prep'
    if word in ('during', 'since', 'within', 'at', 'through') or word == 'until' and part == 6:
        return 'prepositions'
    if word == 'to' and 'mục đích' in reason:
        return 'verb-infinitive'
    if word in ('from', 'with', 'toward', 'upon', 'to', 'of', 'instead of'):
        return 'prep'
    if word in ('if', 'as soon as', 'whether', 'although', 'while', 'because', 'despite', 'once',
                'unless', 'until', 'before', 'after', 'when', 'in case', 'provided that', 'what',
                'so', 'however', 'otherwise', 'therefore', 'for example', 'in addition',
                'consequently', 'either', 'both', 'but'):
        return 'connector'
    if word.startswith('to '):
        return 'verb-infinitive'
    if re.match(r'(?:(?:had|have|has) been |(?:will )?be |was |were |are |is (?:received|expected))', word) and word != 'has been evaluating':
        return 'passive'
    if word in ('restricted', 'selected', 'reserved', 'authorized', 'marked', 'limited', 'dispatched'):
        return 'passive'
    if word in ('additional', 'slippery', 'sealed', 'costly', 'personal', 'unchanged', 'practical',
                'straightforward', 'sustainable', 'preliminary', 'adjustable', 'reliable', 'clear', 'unobstructed',
                'realistic', 'creative', 'original', 'flexible', 'convenient', 'private', 'efficient',
                'persuasive', 'suitable', 'accessible', 'unattended', 'available', 'mandatory', 'safe',
                'uncertain', 'accurate', 'temporary') or word == 'complete' and 'marked as' in reason:
        return 'pos-adjective'
    if (part == 6 and word == 'access') or word in ('renovation', 'demand', 'permission', 'advice', 'references', 'reliability', 'breakdown', 'clarity', 'accuracy',
                'installation', 'authorization', 'patience', 'calculation', 'quality', 'restoration',
                'participation', 'satisfaction', 'receipt', 'registration', 'enrollment', 'approval',
                'removal', 'stability', 'expansion', 'applicants', 'requirements', 'confirmation', 'delivery'):
        return 'pos-noun'
    if word.endswith('ly') or word in ('together', 'early', 'again'):
        return 'pos-adverb'
    if word.endswith('ing') and ' ' not in word:
        return 'ing'
    if (word.startswith(('had ', 'have ', 'has ', 'will ', 'should ')) or
            word in ('had', 'did', 'was', 'is', 'has', 'were', 'appears', 'examined', 'hosted', 'left', 'opened', 'held', 'acquired', 'aired',
                     'reviewed', 'arrive', 'needs', 'offers', 'permits', 'includes', 'arrives', 'becomes',
                     'depends', 'passes', 'doubles', 'holds', 'begins', 'rises', 'approves', 'shows',
                     'eases', 'finishes', 'requires', 'varies', 'expires', 'postpones', 'receives',
                     'confirms', 'contains', 'leaves', 'sets', 'reinforces', 'fits', 'provide', 'complete', 'donated', 'review', 'direct',
                     'require', 'remain', 'close', 'overlook') or
            (part == 6 and word in ('record', 'return')) or
            (part == 5 and word == 'order') or
            any(t['text'].lower() == 'to ' + word for t in q['options'])):
        return 'verb'
    return 'word'


def practice_key(q, a, text):
    part = q['part']
    if part == 1:
        return category(q, a, a['transcript'][0]['text'])
    if part in (5, 6):
        if part == 5 and text.endswith('ing'):
            return 'ing'
        if text in ('if', 'together', 'on', 'sealed', 'as soon as', 'While', 'was announced', 'is expected',
                    'who', 'additional', 'personally', 'permission', 'whether', 'briefly', 'carefully', 'seeing',
                    'Therefore', 'However', 'when', 'at', 'Otherwise', 'For example', 'for', 'In addition',
                    'because', 'you', 'Although', 'unless', 'before', 'during', 'by') or text.startswith('to ') or 'sentence' in q['stem']:
            return grammar_key(q, a, text)
        return 'verb'
    if q['stem'].startswith('When '):
        return 'time'
    if q['stem'].startswith('According to the roster, who'):
        return 'person'
    if q['stem'].startswith(('How should', 'What should', 'What are', 'What must')):
        return 'detail'
    if part == 2 and q['stem'].startswith(('What is implied', 'How does')):
        return 'reply'
    if part == 7 and q['stem'].startswith('Which entrance'):
        return 'place'
    return category(q, a, text)


def category(q, a, text):
    part = q["part"]
    stem = q["stem"].lower().strip()
    if part == 1:
        if re.search(r'\b(?:is|are) (?:being )?\w+ing\b',text.lower()):
            return "photo_action"
        if re.search(r'\b(?:above|below|beside|near|behind|next to|between|along|under|by|on|across|against)\b',text.lower()):
            return "photo_position"
        return "photo_state"
    if part in (5,6):
        return grammar_key(q, a, text)
    if re.search(r'\b(not mentioned|not stated|except|not indicated|not included|not suggested|not true)\b',stem):
        return "exception"
    if part==2:
        if stem.startswith(("why don't we ", "why don’t we ", 'why not ', 'shall we ', 'how about ', 'what about ')):
            return "suggest"
        if stem.startswith(('how soon ', 'how late ')):
            return "time"
        if stem.startswith(('which exit ', 'which door ')):
            return "place"
        if re.search(r'^how often',stem):
            return "frequency"
        if re.search(r'^how long',stem):
            return "duration"
        if ' or ' in stem:
            return "choice"
        if stem.startswith(('shall i','would you like','can i help','could i help')):
            return "offer"
        if stem.startswith(('can you','could you','would you','please','will you','do you mind','could i ','could we ')):
            return "request"
    if part == 7 and len(a.get('documentEvidence', {})) > 1 and not re.search('best fit|fit best|insert|sentence', stem):
        return 'cross'
    for pattern,key in [
        ('look at the graphic|refer to the graphic|look at the timetable','graphic'),
        ('best fit|fit best|insert|marked .*sentence|sentence .*belong','insertion'),
        ('closest in meaning|most nearly|synonym','meaning'),
        ('why .*say|what .*mean when|imply by|suggest by saying|why .*mention','intention'),
        ('purpose|main subject|mainly|primarily|discussing|main topic|why .* (?:call|writ|posted|sent)','purpose'),
        ('problem|difficulty|issue .*report|concern','problem'),
        ('^what .*do next|^what .*will .*do|^what will .*do|asked to|^what should|requested to|^what must .*do|^what .*offer to do|^what will .*next','next'),
        ('imply|implied|suggested about|inferred|most likely true','inference'),
        ('^who|^whom','person'),('^where|which location|which entrance','place'),
        ('^when|^by when|what time|what date|which day|what day|which date','time'),
        ('^how much|how many|price|what amount','amount'),('^why|what caused','reason'),
    ]:
        if re.search(pattern,stem):
            return key
    return "reply" if part==2 else "detail"


def enrich_mock(q,a):
    text = next(o["text"] for o in q["options"] if o["id"] == a["answerId"])
    part = q["part"]
    if q['id'].startswith('mock-03-q') and q['id'][-3:] in REASONS:
        a['correctReasonVi'] = REASONS[q['id'][-3:]]
        a['rationale'][a['answerId']] = a['correctReasonVi']
    key = category(q,a,text)
    code, tip, example = TIPS[key]
    a["errorCode"] = f'P{part}_{code}'
    a["contrastVi"] = example
    if part == 1:
        a['recognitionTipVi'] = tip
        a['ruleVi'] = f'Đối chiếu mô tả “{text}” với chi tiết trong hình. {a["evidence"]}'
        if a["correctReasonVi"] == 'Đúng với bố trí dự kiến.':
            a["correctReasonVi"] = f'{text} — {a["evidence"]}'
            a["rationale"][a["answerId"]] = a["correctReasonVi"]
        if not a.get("transcript"):
            a["transcript"] = [dict(speaker=o["id"], text=o["text"]) for o in q["options"]]
    elif part in (5,6):
        source = q["stem"] if part==5 else a["evidence"]
        match = re.search(r'_{2,}|\[\d+\]',source)
        anchor = ''
        if match:
            anchor = ' '.join(source[:match.start()].split()[-4:]+['…']+source[match.end():].split()[:4])
        a["recognitionTipVi"] = (f'Xét cụm “{anchor}”. ' if len(anchor)>2 else '') + tip
        a["ruleVi"] = f'Đọc lại cụm đã điền “{anchor.replace("…",text)}”.' if len(anchor)>2 else f'Kiểm tra sự liên kết của câu “{text}” với đoạn văn.'
    else:
        a['recognitionTipVi'] = tip
        proof = next((fragment for spans in a.get("documentEvidence",{}).values() for fragment in spans),a['evidence'])
        if part==2:
            a["ruleVi"] = f'“{q["stem"]}” → “{text}” {a["correctReasonVi"]}'
        else:
            quote = re.search(r'“([^”]+)”',proof)
            proof = quote[1] if quote else proof
            a["ruleVi"] = f'Từ dẫn chứng “{proof}”, đối chiếu với cách diễn đạt “{text}”.'
            if a['correctReasonVi'].startswith("Dữ kiện trên xác nhận"):
                a["correctReasonVi"] = f'“{proof}” là chi tiết giúp chọn “{text}”.'
    return key


def export_mock_guides(root, mocks):
    counts=Counter()
    for entry in mocks:
        if not entry.get('studyPlayable'):
            continue
        folder = root/'mocks'/entry['id']
        answers = read(folder/'answers.json')
        for q in read(folder/'exam.json')['questions']:
            answer = answers[q['id']]
            if answer.get('revision') != q['revision']:
                counts[enrich_mock(q, answer)] += 1
        write(folder/'answers.json',answers)
    return counts


def export_review_bank(root, mocks):
    """Rebuild Part answer keys and the small ID index for pre-existing local history."""
    codes = {}
    archived = {}
    for form in mocks:
        if form.get('studyPlayable'):
            form_id = form['id']
            answers = read(root / 'mocks' / form_id / 'answers.json')
            archive = root / 'answers' / f'archive-{form_id}.json'
            if archive.is_file():
                for qid, prior in read(archive).items():
                    if prior['errorCode'] != answers[qid]['errorCode']:
                        archived[qid] = prior['errorCode']
            codes[form_id] = [answers[f'{form_id}-q{i:03}']['errorCode'] for i in range(1, 201)]
    for part in range(1, 8):
        skill = f'part-{part}'
        path = root / 'answers' / f'{skill}.json'
        answers = read(path)
        for q in read(root / 'questions' / f'{skill}.json')['questions']:
            a = answers[q['id']]
            if a.get('revision') == q['revision']:
                continue
            text = next(o['text'] for o in q['options'] if o['id'] == a['answerId'])
            key = practice_key(q, a, text)
            a['errorCode'] = f'P{part}_{TIPS[key][0]}'
        write(path, answers)
        codes[skill] = [answers[f'study-{skill}-{i:02}']['errorCode'] for i in range(1, 301)]
    write(root.parents[1] / 'src/common/review-codes.json', codes)
    write(root.parents[1] / 'src/common/previous-mock-codes.json', archived)
    return [f'{folder}/review-part-{p}.json' for p in range(2, 8) for folder in ('questions', 'answers')] + [
        path.relative_to(root).as_posix() for path in sorted((root / 'audio/review').glob('*.mp3'))]


if __name__=='__main__':
    root = Path('public/study')
    mocks = read(root/'manifest.json')['mocks']
    counts = export_mock_guides(root, mocks)
    index = read(root/'files.json')
    for form in mocks:
        path = f'mocks/{form["id"]}/answers.json'
        index[path] = sha256((root/path).read_bytes()).hexdigest()
    extra = export_review_bank(root, mocks)
    for name in [*extra, *(f'answers/part-{p}.json' for p in range(1, 8))]:
        index[name] = sha256((root/name).read_bytes()).hexdigest()
    write(root/'files.json', dict(sorted(index.items())))
    print(sum(counts.values()),len(counts),counts.most_common(5))
