"""Publish single-blank workplace items in place of tense metalinguistic prompts."""
from pathlib import Path
from random import Random
import re

from content_pipeline import read, write, sha256
from study_explanations import RULES

# The two sets have disjoint actions, occupations and objects.
def situations(skill, pool):
    data = Path(__file__).with_name('tense_workplaces.txt').read_text(encoding='utf-8')
    section = data.split('\n---\n')[pool == 'topic-test']
    rows = []
    for line in section.splitlines():
        role, person, forms, action, *objects = line.split('|')
        for obj, thing in zip(objects[::2], objects[1::2]):
            rows.append((role, person, forms.split(), action, obj, thing))
    Random(skill + pool).shuffle(rows)
    return iter(rows)


def pairs(text):
    return [pair.split('|') for pair in text.split('/')]


PAST = pairs('yesterday afternoon|chiều hôm qua/last Thursday|thứ Năm tuần trước/two weeks ago|hai tuần trước/'
             'during the pilot project last year|trong dự án thử nghiệm năm ngoái/last quarter|quý trước/'
             'on the final day of the previous contract|vào ngày cuối của hợp đồng trước/'
             'during last month’s staff shortage|trong đợt thiếu nhân sự tháng trước/'
             'shortly after the merger last May|ngay sau vụ sáp nhập hồi tháng Năm vừa qua')
NOW = pairs('at this very moment|ngay lúc này/right now|lúc này/as we speak|ngay lúc chúng ta nói chuyện/'
            'at present|hiện giờ/at the moment|vào lúc này/currently|hiện nay')
SO_FAR = pairs('so far this month|tính đến thời điểm này trong tháng/since the branch opened|từ khi chi nhánh mở cửa/'
               'since the start of the quarter|từ đầu quý đến nay/so far this year|tính đến nay trong năm/'
               'since the project began|kể từ khi dự án bắt đầu/since taking on the assignment|từ khi nhận nhiệm vụ/'
               'to date|tính đến nay/over the past three weeks|trong ba tuần vừa qua')
SINCE = pairs('since early this morning|từ sáng sớm hôm nay/since the start of the shift|từ đầu ca/'
              'since Monday morning|từ sáng thứ Hai/since the office reopened|kể từ khi văn phòng mở lại/'
              'since noon|từ trưa/since returning from lunch|từ khi nghỉ trưa xong/'
              'for the past two hours|suốt hai giờ vừa qua/for the last few days|suốt mấy ngày qua')
BEFORE = pairs('the supervisor arrived|giám sát viên tới/the power went out|mất điện/the alarm sounded|chuông báo động reo/'
               'the director called|giám đốc gọi điện/the morning meeting began|cuộc họp sáng bắt đầu/'
               'the inspection started|đợt kiểm tra bắt đầu/the second shift began|ca thứ hai bắt đầu/'
               'the main office closed|văn phòng chính đóng cửa/the client called back|khách hàng gọi lại')
FUTURE = pairs('tomorrow morning|sáng mai/next Tuesday|thứ Ba tới/later this week|cuối tuần này/'
               'during the next shift|trong ca tới/next month|tháng tới/as soon as approval arrives|ngay khi được phê duyệt/'
               'after the next briefing|sau buổi phổ biến thông tin tới/before the next review|trước kỳ đánh giá tới')
AT = pairs('at this time tomorrow|vào giờ này ngày mai/at noon next Monday|vào trưa thứ Hai tới/'
           'at ten tomorrow morning|lúc mười giờ sáng mai/when you visit tomorrow|khi bạn ghé thăm ngày mai/'
           'when the delegation arrives next week|khi đoàn đến tuần tới/at three tomorrow afternoon|lúc ba giờ chiều mai/'
           'when the next shift arrives tomorrow|khi ca tiếp theo đến ngày mai/at this time next Friday|vào giờ này thứ Sáu tới')
BY = pairs('by noon tomorrow|đến trưa mai/by the time the director arrives tomorrow|đến khi giám đốc tới ngày mai/'
           'by the end of next week|đến cuối tuần tới/by this time tomorrow|đến giờ này ngày mai/'
           'by the time the new shift starts tomorrow|đến khi ca mới bắt đầu ngày mai/'
           'by next Friday afternoon|đến chiều thứ Sáu tới/by the end of the upcoming quarter|đến hết quý tới/'
           'by the time the client returns next month|đến khi khách hàng quay lại tháng tới')
LENGTH = pairs('two hours|hai giờ/three hours|ba giờ/nearly an hour|gần một giờ/over four hours|hơn bốn giờ/'
               'ninety minutes|chín mươi phút/half an hour|nửa giờ/several hours|vài giờ')


def cap(text):
    return text[0].upper() + text[1:]


def context(tense, rng, subject, person, action, obj, thing):
    length, duration = rng.choice(LENGTH)
    phrase = f'{subject} ___ the {obj}'
    task = f'{action} các {thing}'
    if tense == 'present-continuous':
        clue, vi = rng.choice(NOW)
        en, vn = phrase, f'{person} đang {task}'
        suffix, extra = rng.choice([('', ''), (', so please call back later', ', vì vậy vui lòng gọi lại sau'),
                                    (', according to the live update', ', theo thông tin vừa cập nhật')])
    elif tense == 'present-perfect':
        clue, vi = rng.choice(SO_FAR)
        en, vn = f'{subject} ___ all the {obj} on the list', f'{person} đã {action} toàn bộ {thing} trong danh sách'
        suffix = extra = ''
    elif tense == 'present-perfect-continuous':
        clue, vi = rng.choice(SINCE)
        en, vn = phrase, f'{person} liên tục {task}'
        suffix, extra = rng.choice([(', and the work is still in progress', ' và công việc vẫn đang tiếp diễn'),
                                    (', but there is still more to do', ' nhưng vẫn còn việc phải làm'),
                                    (' without a break', ' mà chưa nghỉ')])
    elif tense == 'past-simple':
        clue, vi = rng.choice(PAST)
        en, vn = phrase, f'{person} đã {task}'
        suffix = extra = ''
    elif tense in ('past-continuous', 'past-perfect', 'past-perfect-continuous'):
        event, meaning = rng.choice(BEFORE)
        if tense == 'past-continuous':
            clue, vi = 'when ' + event, 'khi ' + meaning
            en, vn = phrase, f'{person} đang {task}'
        else:
            clue, vi = 'by the time ' + event, 'tính đến lúc ' + meaning
            if tense == 'past-perfect':
                en, vn = f'{subject} ___ all the {obj}', f'{person} đã {action} xong toàn bộ {thing}'
            else:
                en, vn = f'{phrase} for {length}', f'{person} đã liên tục {task} được {duration}'
        suffix = extra = ''
    elif tense == 'future-simple':
        clue, vi = rng.choice(FUTURE)
        opening, intro = rng.choice(pairs('We expect that|chúng tôi dự kiến/Management has confirmed that|ban quản lý đã xác nhận rằng/'
                                          'The client has been assured that|khách hàng được đảm bảo rằng/'
                                          'Our director predicts that|giám đốc dự đoán rằng/'
                                          'The contract specifies that|hợp đồng quy định rằng'))
        return f'{opening} {phrase} {clue}.', f'{cap(intro)} {person} sẽ {task} {vi}.', clue
    elif tense == 'future-continuous':
        clue, vi = rng.choice(AT)
        en, vn = phrase, f'{person} sẽ đang {task}'
        suffix, extra = rng.choice([('', ''), (', so the team will be busy', ', nên cả nhóm sẽ bận'),
                                    (', according to the new schedule', ', theo lịch mới')])
    elif tense in ('future-perfect', 'future-perfect-continuous'):
        clue, vi = rng.choice(BY)
        if tense == 'future-perfect':
            en, vn = f'{subject} ___ all the {obj}', f'{person} sẽ {action} xong toàn bộ {thing}'
        else:
            if 'quarter' in clue or 'month' in clue or 'week' in clue or 'Friday' in clue:
                length, duration = rng.choice(pairs('six months|sáu tháng/two years|hai năm/three weeks|ba tuần'))
            en, vn = f'{phrase} for {length}', f'{person} sẽ {task} liên tục được {duration}'
        suffix = extra = ''
    else:
        raise ValueError(tense)
    if rng.randrange(2) or clue == 'currently' or clue.startswith(('since taking', 'by ')):
        return f'{cap(clue)}, {en}{suffix}.', f'{cap(vi)}, {vn}{extra}.', cap(clue)
    return f'{cap(en)} {clue}{suffix}.', f'{cap(vn)} {vi}{extra}.', clue


def options(forms, tense, plural, rng):
    base, past, pp, ing = forms
    be, was, have = ('are', 'were', 'have') if plural else ('is', 'was', 'has')
    verbs = {
        'present-continuous': f'{be} {ing}',
        'present-perfect': f'{have} {pp}',
        'present-perfect-continuous': f'{have} been {ing}',
        'past-simple': past,
        'past-continuous': f'{was} {ing}',
        'past-perfect': f'had {pp}',
        'past-perfect-continuous': f'had been {ing}',
        'future-simple': f'will {base}',
        'future-continuous': f'will be {ing}',
        'future-perfect': f'will have {pp}',
        'future-perfect-continuous': f'will have been {ing}',
    }
    correct = verbs[tense]
    wrong = {}
    if tense.startswith('present-') or tense == 'past-continuous':
        first, rest = correct.split(' ', 1)
        other = {'is': 'are', 'are': 'is', 'was': 'were', 'were': 'was', 'has': 'have', 'have': 'has'}
        wrong[other[first] + ' ' + rest] = f'Chủ ngữ số {"nhiều" if plural else "ít"} cần trợ động từ “{first}”.'
    passive = {
        'present-continuous': f'{be} being {pp}', 'present-perfect': f'{have} been {pp}',
        'present-perfect-continuous': f'{have} been {pp}', 'past-simple': f'{was} {pp}',
        'past-continuous': f'{was} being {pp}', 'past-perfect': f'had been {pp}',
        'past-perfect-continuous': f'had been {pp}', 'future-simple': f'will be {pp}',
        'future-continuous': f'will be {pp}', 'future-perfect': f'will have been {pp}',
        'future-perfect-continuous': f'will have been {pp}',
    }
    wrong[passive[tense]] = 'Dạng bị động đảo vai trò trong câu. Chính chủ ngữ thực hiện công việc với tân ngữ phía sau.'
    if tense == 'future-continuous':
        wrong[f'will have {ing}'] = 'Để diễn tả hành động đang diễn ra tại mốc tương lai, dùng will be trước V-ing.'
    elif tense.endswith('perfect-continuous'):
        aux = correct.split(' been ')[0]
        wrong[f'{aux} {ing}'] = 'Thiếu been giữa trợ động từ hoàn thành và V-ing.'
    elif tense.endswith('perfect') and base != pp:
        wrong[correct.removesuffix(pp) + base] = f'Sau trợ động từ hoàn thành cần phân từ “{pp}”.'
    elif tense == 'future-simple':
        wrong[f'will {ing}'] = f'Sau will phải dùng dạng nguyên mẫu “{base}”.'
    wrong[ing] = 'V-ing đứng một mình không làm động từ chính mang thì trong mệnh đề này.'
    wrong['to ' + base] = 'Cụm to V không thể tự làm vị ngữ chính ở đây.'
    periods = {'past': 'quá khứ', 'present': 'hiện tại', 'future': 'tương lai'}
    period, aspect = tense.split('-', 1)
    for other_period, name in periods.items():
        # A present progressive can also describe a scheduled future event.
        if other_period == period or (tense == 'future-continuous' and other_period == 'present'):
            continue
        other = other_period + '-' + aspect
        if other not in verbs:
            other = other_period + '-perfect'
        wrong[verbs[other]] = f'Dạng này lấy {name} làm mốc, trong khi câu đang xét mốc {periods[period]}.'
    # Mix a tense contrast with agreement, voice or auxiliary traps.
    time_choices = [text for text in wrong if text in verbs.values()]
    trap = rng.choice([text for text in wrong if text not in verbs.values() and text not in (ing, 'to ' + base)])
    selected = [correct, trap, rng.choice(time_choices)]
    choices = [*selected, rng.choice([w for w in wrong if w not in selected])]
    rng.shuffle(choices)
    return choices, correct, wrong


def make_item(q, situation):
    rng = Random(q['id'])
    skill = q['skill']
    tense = skill.removeprefix('tense-')
    role, person, forms, action, obj, thing = situation
    plural = rng.choice([True, False])
    if plural:
        subject, worker = rng.choice([(f'the {role}s', f'các {person}'), (f'our {role}s', f'các {person} của chúng tôi'),
                                      (f'two of our {role}s', f'hai trong số các {person} của chúng tôi')])
    else:
        subject, worker = rng.choice([(f'the {role}', person), (f'our {role}', f'{person} của chúng tôi'),
                                      (f'one of the {role}s', f'một trong các {person}')])
    stem, translation, clue = context(tense, rng, subject, worker, action, obj, thing)
    choices, correct, wrong = options(forms, tense, plural, rng)
    code, tip, example = RULES[skill]
    reason = f'Dấu hiệu “{clue}” giúp chọn “{correct}” cho chủ ngữ “{subject}”. {tip}'
    opts = dict(zip('ABCD', choices))
    q.update(stem=stem, revision=2, options=[dict(id=k, text=v) for k, v in opts.items()])
    return dict(answerId='ABCD'[choices.index(correct)], correctReasonVi=reason,
                rationale={k: reason if v == correct else f'“{v}” — {wrong[v]}' for k, v in opts.items()},
                evidence=clue, sentenceTranslationVi=translation, ruleVi=tip,
                recognitionTipVi=f'Đọc “{clue}” cùng cụm “{subject} ___ the {obj}”. {tip}',
                contrastVi=example, errorCode=code + '_CONTEXT')


def replace_meaning(skill, questions, answers, legacy):
    if not skill.startswith('tense-') or skill == 'tense-present-simple':
        return
    pools = {pool: situations(skill, pool) for pool in ('practice', 'topic-test')}
    for q in questions:
        ident = q['id']
        if answers[ident].get('errorCode', '').endswith('_CONTEXT'):
            answers[ident] = make_item(q, next(pools[q['pool']]))
            continue
        if q['revision'] != 1 or not any(re.search('[ạ-ỹ]', o['text']) for o in q['options']):
            continue
        old = answers[ident]
        code, tip, contrast = RULES[skill]
        # An unfinished session holds its original options. Keep its grading key separate.
        legacy[ident] = {k: old[k] for k in ('answerId', 'rationale', 'ruleVi', 'correctReasonVi', 'evidence')}
        legacy[ident].update(errorCode=code + '_CONTEXT', recognitionTipVi=tip, contrastVi=contrast)
        answers[ident] = make_item(q, next(pools[q['pool']]))


if __name__ == '__main__':
    root = Path('public/study')
    index = read(root / 'files.json')
    legacy = {}
    for path in sorted((root / 'questions').glob('tense-*.json')):
        pack = read(path)
        answer_path = root / 'answers' / path.name
        keys = read(answer_path)
        replace_meaning(path.stem, pack['questions'], keys, legacy)
        if any(a.get('errorCode', '').endswith('_CONTEXT') for a in keys.values()):
            for target, data in [(path, pack), (answer_path, keys)]:
                write(target, data)
                index[target.relative_to(root).as_posix()] = sha256(target)
    if legacy:
        name = 'answers/legacy-tense.json'
        if (root / name).exists():
            legacy = {**read(root / name), **legacy}
        write(root / name, legacy)
        index[name] = sha256(root / name)
    write(root / 'files.json', dict(sorted(index.items())))
    print('Replaced', len(legacy))
