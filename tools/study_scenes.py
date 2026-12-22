"""Render the audio that accompanies the curated independent photographs."""
import json
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import subprocess
import sys
import vocabulary_audio as voice

KEY = "part-1-scenes"


def initialize():
    voice.start_worker()


@lru_cache(maxsize=128)
def clip(text, speaker):
    import numpy as np
    from piper import SynthesisConfig
    chunks = list(voice.engine.synthesize(text, syn_config=SynthesisConfig(speaker_id=speaker, length_scale=1.06)))
    wave = np.concatenate([c.audio_float_array for c in chunks])
    peak = np.max(np.abs(wave))
    if not np.isfinite(peak) or peak < .01 or len(wave) < voice.RATE * .1:
        raise ValueError(text)
    return (wave / peak * 23500).astype('<i2').tobytes()


def render(entry):
    from imageio_ffmpeg import get_ffmpeg_exe
    q, audio = entry
    path = voice.ROOT / 'public' / audio
    speaker = (20, 80, 41, 65)[int(path.stem) % 4]
    if path.is_file() and path.stat().st_size > 20000 and '--force' not in sys.argv:
        return
    pause = bytes(2 * int(voice.RATE * .35))
    raw = b''.join(pause + clip(o['id'] + '.', speaker) + pause + clip(o['text'], speaker) + pause for o in q['options'])
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(voice.RATE),
                    '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '56k', '-threads', '1', str(path)],
                   input=raw, check=True)


if __name__ == '__main__':
    if voice.hash_file(voice.VOICE) != voice.MODEL_SHA or voice.hash_file(voice.VOICE.with_suffix('.onnx.json')) != voice.CONFIG_SHA:
        raise ValueError('Unexpected voice')
    (voice.ROOT/'public/study/audio'/KEY).mkdir(exist_ok=True)
    pack = json.loads((voice.ROOT / f'public/study/questions/{KEY}.json').read_bytes())
    entries = [(q, pack['stimuli'][q['stimulusId']]['audio']) for q in pack['questions']]
    with ProcessPoolExecutor(max_workers=3, initializer=initialize) as pool:
        for n, _ in enumerate(pool.map(render, entries), 1):
            if n % 50 == 0:
                print(n, flush=True)
