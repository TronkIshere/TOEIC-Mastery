"""Independent listening diagrams. Render speech once on the editorial machine."""
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path
from random import Random
import subprocess
import sys
import vocabulary_audio as voice

KEY = "part-1-scenes"
NAMES = dict(zip("camera clock backpack laptop printer suitcase guitar umbrella kettle book briefcase trophy gift lamp phone mug bicycle fan".split(),
                 "máy ảnh|đồng hồ|ba lô|máy tính xách tay|máy in|va li|đàn ghi-ta|ô|ấm đun nước|sách|cặp tài liệu|cúp|hộp quà|đèn bàn|điện thoại|cốc|xe đạp|quạt".split("|")))
SLOTS = ['top left', 'top middle', 'top right', 'bottom left', 'bottom middle', 'bottom right']
VI = ['trên bên trái', 'trên ở giữa', 'trên bên phải', 'dưới bên trái', 'dưới ở giữa', 'dưới bên phải']
LABELS = 'ABCD'


def generate(nodes):
    rng = Random(64508)
    questions, answers, stimuli = [], {}, {}
    seen = set()
    for number in range(1, 301):
        scene = rng.sample(list(NAMES), 6)
        while tuple(scene) in seen:
            scene = rng.sample(list(NAMES), 6)
        seen.add(tuple(scene))
        pool = 'practice' if number <= 200 else 'topic-test'
        key = f"{KEY}-{number:03}"
        audio = f"study/audio/{KEY}/{number:03}.mp3"
        stimuli[key] = dict(id=key, kind="shelf", objects=scene, audio=audio)
        truth = rng.randrange(4)
        options, reasons, lines, translations = [], {}, [], []
        style = number % 3
        anchors = rng.sample(range(6), 4)
        # The four claims refer to four different objects. Exactly one location is true.
        for j, (label, actual) in enumerate(zip(LABELS, anchors)):
            obj = scene[actual]
            if style == 0:
                pos = actual if truth == j else rng.choice([x for x in range(6) if x != actual])
                en = f"The {obj} is in the {SLOTS[pos]} compartment."
                vi = f"{NAMES[obj].capitalize()} nằm trong ngăn {VI[pos]}."
                valid = pos == actual
            elif style == 1:
                top = actual < 3 if truth == j else actual >= 3
                en = f"The {obj} is on the {'upper' if top else 'lower'} shelf."
                vi = f"{NAMES[obj].capitalize()} nằm trên kệ {'trên' if top else 'dưới'}."
                valid = top == (actual < 3)
            else:
                col = actual % 3 if truth == j else rng.choice([x for x in range(3) if x != actual % 3])
                en = f"The {obj} is " + ["on the left.", "in the middle column.", "on the right."][col]
                vi = f"{NAMES[obj].capitalize()} nằm ở cột " + ['bên trái.', 'giữa.', 'bên phải.'][col]
                valid = col == actual % 3
            assert valid == (truth == j)
            reasons[label] = ('Khớp hình. ' if valid else 'Sai vị trí. ') + f"{NAMES[obj].capitalize()} nằm ở ngăn {VI[actual]}."
            options.append(dict(id=label, text=en))
            lines.append(dict(speaker=label, text=en))
            translations.append(label + '. ' + vi)
        questions.append(dict(id=key, family=key, skill=KEY, type="toeic-mcq", part=1, status="study",
            stem="Which statement matches the illustration?", revision=1, nodeIds=nodes, pool=pool,
            stimulusId=key, options=options))
        correct = LABELS[truth]
        answers[key] = dict(answerId=correct, rationale=reasons, correctReasonVi=reasons[correct],
            evidence=options[truth]['text'], transcript=lines, sentenceTranslationVi='\n'.join(translations),
            ruleVi="Xác định vị trí từ góc nhìn của người quan sát. Upper và lower chỉ tầng, left và right chỉ bên.",
            errorCode=['LISTEN_COMPARTMENT', 'LISTEN_SHELF', 'LISTEN_COLUMN'][style],
            recognitionTipVi=['Ghép cả tầng và cột trước khi chọn.', 'Nghe upper hoặc lower rồi kiểm tra đúng đồ vật.',
                              'Dò từng cột từ trái sang phải, không phụ thuộc tầng.'][style],
            contrastVi=f"The {scene[0]} is above the {scene[3]}. ↔ The {scene[3]} is below the {scene[0]}. Hai câu mô tả cùng vị trí.")
    return questions, answers, stimuli


def initialize():
    voice.start_worker()


@lru_cache(maxsize=None)
def clip(text):
    import numpy as np
    from piper import SynthesisConfig
    chunks = list(voice.engine.synthesize(text, syn_config=SynthesisConfig(speaker_id=20, length_scale=1.06)))
    wave = np.concatenate([c.audio_float_array for c in chunks])
    peak = np.max(np.abs(wave))
    if not np.isfinite(peak) or peak < .01 or len(wave) < voice.RATE * .1:
        raise ValueError(text)
    return (wave / peak * 23500).astype('<i2').tobytes()


def render(q):
    from imageio_ffmpeg import get_ffmpeg_exe
    path = voice.ROOT/'public/study/audio'/KEY/(q['id'].split('-')[-1]+'.mp3')
    if path.is_file() and path.stat().st_size > 20000 and '--force' not in sys.argv:
        return
    pause = bytes(2 * int(voice.RATE * .35))
    raw = b''.join(pause + clip(o['id'] + '.') + pause + clip(o['text']) + pause for o in q['options'])
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(voice.RATE),
                    '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '56k', '-threads', '1', str(path)],
                   input=raw, check=True)


if __name__ == '__main__':
    if voice.hash_file(voice.VOICE) != voice.MODEL_SHA or voice.hash_file(voice.VOICE.with_suffix('.onnx.json')) != voice.CONFIG_SHA:
        raise ValueError('Unexpected voice')
    (voice.ROOT/'public/study/audio'/KEY).mkdir(exist_ok=True)
    with ProcessPoolExecutor(max_workers=3, initializer=initialize) as pool:
        for n, _ in enumerate(pool.map(render, generate([])[0]), 1):
            if n % 50 == 0:
                print(n, flush=True)
