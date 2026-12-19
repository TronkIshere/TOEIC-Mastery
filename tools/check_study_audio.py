"""Decode the study collection locally. Requires PyAV and NumPy."""
import json
from pathlib import Path
import sys

sys.path.insert(0, '.editorial-cache/asr-python')
import av
import numpy as np

root = Path('public/study')
index = json.loads((root/'files.json').read_bytes())
files = [root/name for name in index if name.endswith('.mp3')]
durations = {}
for path in files:
    with av.open(str(path)) as audio:
        stream = audio.streams.audio[0]
        seconds, peak, active = 0, 0, 0
        for frame in audio.decode(stream):
            delta = frame.samples/frame.sample_rate
            level = float(np.abs(frame.to_ndarray()).max())
            if not np.isfinite(level):
                raise ValueError(path)
            seconds += delta
            peak = max(peak,level)
            if level > .01:
                active += delta
        if active < .1 or peak < .02 or seconds < .15:
            raise ValueError(f'Weak or empty audio: {path}, {seconds}, {peak}')
        if 'part-1-scenes' in path.parts and seconds < 7:
            raise ValueError(f'Short listening clip: {path}')
        durations[path.as_posix()] = seconds
print('Decoded', len(durations), 'MP3s,', round(sum(durations.values())/60,1), 'minutes.')
for f in sorted((root/'mocks').glob('*/exam.json')):
    exam=json.loads(f.read_bytes())
    if abs(durations['public/'+exam['audioPath']]*1000 - exam['listeningMs']) > 500:
        raise ValueError(f'Duration mismatch: {f}')
