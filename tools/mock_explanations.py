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
        if part == 6 and ('sentence' in stem or len(text.split())>6):
            return "insertion"
        reason = a["correctReasonVi"].lower()
        for pattern,key in [
            ('bị động|nhận hành động','passive'),('trạng từ','pos-adverb'),('tính từ','pos-adjective'),
            ('cần danh từ|danh từ (?:làm|chỉ|số)|là danh từ','pos-noun'),('sở hữu','possessive'),
            ('quan hệ','relative-clauses'), ('phản thân','reflexive'),('liên từ|tương phản|kết quả|nối hai','connector'),
            ('giới từ','prepositions'),('so sánh','comparison'),('động từ|quá khứ|hiện tại|nguyên mẫu','verb'),
        ]:
            if re.search(pattern,reason):
                return key
        return "word"
    if re.search(r'\b(not mentioned|not stated|except|not indicated|not included|not suggested|not true)\b',stem):
        return "exception"
    if part==2:
        if re.search(r'^how often',stem):
            return "frequency"
        if re.search(r'^how long',stem):
            return "duration"
        if ' or ' in stem:
            return "choice"
        if stem.startswith(('shall i','would you like','can i help','could i help')):
            return "offer"
        if stem.startswith(('can you','could you','would you','please','will you')):
            return "request"
    for pattern,key in [
        ('look at the graphic|refer to the graphic','graphic'),
        ('best fits|insert|marked .*sentence|sentence .*belong','insertion'),
        ('closest in meaning|most nearly|synonym','meaning'),
        ('why .*say|what .*mean when|imply by|why .*mention','intention'),
        ('purpose|mainly|primarily|discussing|main topic|why .* (?:call|writ|posted|sent)','purpose'),
        ('problem|difficulty|issue .*report|concern','problem'),
        ('next|what .*will|what will|asked to|what should|requested to','next'),
        ('implied|suggested about|inferred|most likely true','inference'),
        ('^who|^whom','person'),('^where|which location','place'),
        ('^when|what time|what date|which day|what day|which date','time'),
        ('^how much|how many|price|what amount','amount'),('^why|what caused','reason'),
    ]:
        if re.search(pattern,stem):
            return key
    if len(a.get('documentEvidence',{}))>1:
        return "cross"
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
            counts[enrich_mock(q,answers[q['id']])]+=1
        write(folder/'answers.json',answers)
    return counts


if __name__=='__main__':
    root = Path('public/study')
    mocks = read(root/'manifest.json')['mocks']
    counts = export_mock_guides(root, mocks)
    index = read(root/'files.json')
    for form in mocks:
        path = f'mocks/{form["id"]}/answers.json'
        index[path] = sha256((root/path).read_bytes()).hexdigest()
    write(root/'files.json', index)
    print(sum(counts.values()),len(counts),counts.most_common(5))
