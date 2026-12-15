#!/usr/bin/env python3
"""Verify literal seed records; does not certify linguistic accuracy or exam independence."""
import json, collections, pathlib, hashlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
def load(path): return json.loads(path.read_text(encoding='utf-8'))
def rows(path): return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines() if line.strip()]
manifest=load(ROOT/'content/manifest.json')
cur=load(ROOT/'content/source/curriculum.json')
assert len(cur['headings'])==383
assert hashlib.sha256((ROOT/'content/source'/cur['sourceFile']).read_bytes()).hexdigest()==cur['sha256']
assert sum(b['kind']=='table' for b in rows(ROOT/'content/source/blocks.jsonl'))==127
practice_stim=rows(ROOT/'content/stimuli/practice-stimuli.jsonl')
assert len({s['id'] for s in practice_stim})==len(practice_stim)
ps={s['id']:s for s in practice_stim}
allq=[]; allm=[]; blocks=[]
def validate(q,stim):
    assert q['status']=='draft',q['id']
    assert q['stem'].strip(),q['id']
    opts=q['options']
    assert 2<=len(opts)<=4,q['id']
    assert len({o['id'] for o in opts})==len(opts),q['id']
    assert len({o['text'] for o in opts})==len(opts),q['id']
    assert q['answerOptionId'] in {o['id'] for o in opts},q['id']
    assert all(o['reasonVi'].strip() for o in opts),q['id']
    assert q['explanation']['correctReasonVi'].strip(),q['id']
    if q.get('stimulusId'): assert q['stimulusId'] in stim,q['id']
    if q.get('part') in (1,2) and q.get('stimulusId'):
        st=stim[q['stimulusId']]
        audio_options={x['optionId']:x['text'] for x in st.get('audioTranscript',[]) if 'optionId' in x}
        assert audio_options=={x['id']:x['text'] for x in opts},q['id']
    return q
for b in manifest['buckets']:
    rr=rows(ROOT/b['path']);assert len(rr)==300,b['id'];assert all(q['primarySkillId']==b['id'] for q in rr)
    for q in rr:validate(q,ps)
    allq+=rr
for p in sorted((ROOT/'content/exams').glob('mock-*.json')):
    e=load(p);assert e['status']=='draft-not-exam-ready';rr=e['questions'];ss={s['id']:s for s in e['stimuli']}
    assert [q['number'] for q in rr]==list(range(1,201)),e['id']
    assert collections.Counter(q['part'] for q in rr)=={1:6,2:25,3:39,4:30,5:30,6:16,7:54},e['id']
    for q in rr:validate(q,ss)
    allm+=rr
ids=[q['id'] for q in allq+allm];assert len(ids)==len(set(ids));assert len(allq)==27900;assert len(allm)==4000
f1={q['variantFamilyId'] for q in allq};f2={q['variantFamilyId'] for q in allm};overlap=f1&f2
print('PASS structural seed checks only')
print(f'{len(allq):,} topic draft records; {len(allm):,} mock draft records; {len(ids):,} unique IDs')
print(f'Cross-pool family overlap: {len(overlap)}; strict publication BLOCKED')
print('Approved items: 0; media ready: 0. No linguistic or independent-test certification.')
