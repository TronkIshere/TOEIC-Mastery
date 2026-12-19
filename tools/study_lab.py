"""Build new exercises from existing annotated sentence cores, keeping assessment pools apart."""
from collections import Counter
from hashlib import sha256
import random
import re

from content_pipeline import read, write
import study_scenes

ROLES = {'S': 'Chủ ngữ', 'V': 'Động từ', 'O': 'Tân ngữ trực tiếp', 'Oi': 'Tân ngữ gián tiếp',
         'C': 'Bổ ngữ chủ ngữ', 'Co': 'Bổ ngữ tân ngữ', 'A': 'Trạng ngữ bắt buộc'}
KEY = 'structure-lab'


def options(values):
    return [dict(id=letter, text=value) for letter, value in zip('ABCD', values)]


def cores(root, skills):
    seen = set()
    for skill in skills:
        if not re.fullmatch('structure-(sv|svo|svc|sva|svoo|svoc|svoa)', skill['id']):
            continue
        answers = read(root/f"answers/{skill['id']}.json")
        for q in read(root/f"questions/{skill['id']}.json")['questions']:
            a = answers[q['id']]
            sentence = a['evidence']
            match = re.search(r'S = [^.]+', a['ruleVi'])
            if not match or sentence in seen:
                continue
            pairs = [s.split(' = ') for s in match[0].split(' · ')]
            if any(len(pair) != 2 or pair[0] not in ROLES for pair in pairs):
                continue
            if ' '.join(value for _, value in pairs) + '.' != sentence:
                continue
            if len(set(text for _, text in pairs)) != len(pairs):
                continue
            seen.add(sentence)
            yield q, a, pairs


def structures(root, skills):
    rng = random.Random(1827)
    source = list(cores(root, skills))
    questions, answers = [], {}
    for pool, count in [('practice', 200), ('topic-test', 100)]:
        candidates = [item for item in source if item[0]['pool'] == pool]
        rng.shuffle(candidates)
        for i in range(count):
            task = ['roles', 'order', 'repair'][i % 3]
            index = next(j for j, (_, _, pairs) in enumerate(candidates) if len(pairs) >= 3 or task == 'roles')
            old, a, pairs = candidates.pop(index)
            key = 'lab-' + old['id']
            sentence = a['evidence']
            labels = dict((text, role) for role, text in pairs)
            parts = list(labels)
            shuffled = parts[:]
            while shuffled == parts:
                rng.shuffle(shuffled)
            opts = options(shuffled)
            q = dict(id=key, family=old['family'], status='study', pool=pool, skill=KEY, task=task,
                     nodeIds=old['nodeIds'], revision=1, options=opts, type='span-role')
            answer = dict(ruleVi=a['ruleVi'], evidence=sentence, contrastVi=a['contrastVi'],
                          sentenceTranslationVi=a['sentenceTranslationVi'], errorCode='SYNTAX_'+task.upper()+'_'+old['skill'][10:].upper())
            if a.get('explanationSource'):
                answer['explanationSource'] = a['explanationSource']
            if task == 'repair':
                # Show a sentence with the finite verb at the end. Restore standard declarative order.
                broken = parts[:1] + parts[2:] + parts[1:2]
                q.update(type='mcq', stem='Sửa trật tự câu kể theo mẫu chủ ngữ đứng trước động từ. “' + ' '.join(broken) + '.”')
                choices = [parts, broken, [parts[1], parts[0], *parts[2:]]]
                rng.shuffle(choices)
                q['options'] = options([' '.join(seq)+'.' for seq in choices])
                reasons = ['Đúng trật tự. Cụm động từ đi ngay sau chủ ngữ.' if x == parts else
                           'Động từ bị đẩy xuống cuối câu.' if x == broken else
                           'Động từ đứng trước chủ ngữ, sai với mẫu câu kể được yêu cầu.' for x in choices]
                answer.update(answerId='ABC'[choices.index(parts)], rationale=dict(zip('ABC', reasons)),
                              recognitionTipVi='Giữ nguyên chủ ngữ và xác định cụm động từ hữu hạn cần chuyển lên ngay sau nó.',
                              correctReasonVi=f'Đặt “{parts[1]}” sau chủ ngữ “{parts[0]}”. {sentence}')
            else:
                ordering = task == 'order'
                spans = opts if ordering else options(parts)
                roles = ([dict(id=str(n), text=f'Vị trí {n}') for n in range(1, len(parts)+1)] if ordering else
                         [dict(id=k, text=k+' · '+v) for k, v in ROLES.items()])
                rubric = {o['id']: str(parts.index(o['text'])+1) if ordering else labels[o['text']] for o in spans}
                q['roleTask'] = dict(spans=spans, roles=roles)
                q['stem'] = ('Sắp xếp các cụm thành câu kể theo trật tự thông thường, bắt đầu bằng chủ ngữ.' if ordering
                             else 'Gán vai trò cho từng cụm trong câu “'+sentence+'”')
                q['options'] = spans
                answer.update(answerId=next(o['id'] for o in spans if o['text']==parts[0]),
                              rationale={o['id']: ROLES[labels[o['text']]] for o in spans},
                              correctReasonVi=sentence+' '+ ' · '.join(role+' = '+text for role, text in pairs),
                              recognitionTipVi=('Đặt chủ ngữ ở vị trí đầu, tiếp đến là động từ rồi các thành phần mà động từ yêu cầu.'
                                                if ordering else 'Tìm động từ trước, rồi hỏi ai thực hiện và động từ cần thành phần nào.'),
                              spanRubrics=[rubric])
            questions.append(q)
            answers[key] = answer
    return questions, answers, {}


def export_extra(root, skills):
    skills[:] = [x for x in skills if x['id'] not in (KEY, study_scenes.KEY)]
    files = []
    for key, title, base, build in [
        (KEY, 'Thực hành gán vai trò, xếp cụm và sửa câu', 'structure-patterns', lambda nodes: structures(root, skills)),
        (study_scenes.KEY, 'Part 1 · Nghe mô tả hình minh họa độc lập', 'part-1', study_scenes.generate),
    ]:
        ref = next(x for x in skills if x['id']==base)
        qs, answers, stimuli = build(ref['nodeIds'])
        assert Counter(q['pool'] for q in qs) == {'practice':200, 'topic-test':100}
        assert len(answers) == len({q['family'] for q in qs}) == 300
        for item in stimuli.values():
            path = item['audio'].removeprefix('study/')
            if not (root/path).is_file():
                raise ValueError('Run python tools/study_scenes.py first')
            files.append(path)
        for folder, data in [('questions', dict(questions=qs, stimuli=stimuli)), ('answers',answers)]:
            name = f'{folder}/{key}.json'
            write(root/name,data)
            files.append(name)
        skills.insert(skills.index(ref), dict(ref, id=key, title=title, families=300, studyPractice=200, studyCheck=100))
    return files


if __name__ == '__main__':
    from pathlib import Path
    root = Path('public/study')
    manifest = read(root/'manifest.json')
    files = export_extra(root, manifest['skills'])
    write(root/'manifest.json', manifest)
    index = read(root/'files.json')
    for name in files + ['manifest.json']:
        index[name] = sha256((root/name).read_bytes()).hexdigest()
    write(root/'files.json', dict(sorted(index.items())))
