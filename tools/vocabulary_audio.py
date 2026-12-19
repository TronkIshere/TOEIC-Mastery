"""Render reusable US pronunciation clips locally with the existing editorial voice."""

import json
import re
import subprocess
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from pathlib import Path

from editorial_part2 import CONFIG_SHA, MODEL_SHA, RATE, VOICE, hash_file

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".editorial-cache/python"
AUDIO = ROOT / "public/study/audio/vocab"
SPEAKER = 20
PHONES = {
    "produce": "pɹˈoʊduːs", "a delegate": "ə dˈɛlɪɡət", "estimate": "ˈɛstɪmət",
    "refund": "ɹˈiːfʌnd", "defect": "dˈiːfɛkt", "survey": "sˈɜːveɪ",
    "résumé": "ɹˈɛzəmeɪ", "sales associate": "sˈeɪlz əsˈoʊsiət",
    "permit": "pˈɜːmɪt", "recall": "ɹˈiːkɔːl",
}

# Display stress before the syllable onset. Keep the editorial speech engine input separate.
IPA_DISPLAY = {
    'recruitment': 'ɹɪˈkɹuːtmənt', 'qualification': 'ˌkwɑːlɪfɪˈkeɪʃən', 'credential': 'kɹɪˈdɛnʃəl',
    'receipt': 'ɹɪˈsiːt', 'supplier': 'səˈplaɪɚ', 'guarantee': 'ˌɡɛɹənˈtiː',
    'advertisement': 'ˌædvɚˈtaɪzmənt', 'reservation': 'ˌɹɛzɚˈveɪʃən', 'application': 'ˌæplɪˈkeɪʃən',
}

# Play examples for bound morphemes, rather than guessing a standalone pronunciation.
READ_AS = {
    "Điều kiện đủ và cần": "necessary and sufficient conditions",
    "Definite article khi chèn câu": "the definite article",
    "Weak forms của to/for/of": "to, for, of",
    "Have trong modal perfect": "should have called",
    "Contractions với 'd": "I'd like to, I'd already left",
    "Contractions với 's": "she's here, she's finished",
    "Contraction negative": "isn't, aren't, didn't",
    "Stress trong câu": "sentence stress",
    "Intonation và ý định": "intonation and intent",
    "-s và -ed trong cụm phụ âm": "desks, asked, worked",
    "Numbers -teen/-ty": "thirteen, thirty, fifteen, fifty",
    "Flapping AmE": "American English flapping",
    "within X business days": "within three business days",
    "attribute A to B": "attribute the increase to demand",
    "from ... to ... / by ...": "from, to, by",
    "FY / Q1–Q4": "F Y, quarter one to quarter four",
    "Attn. / c/o": "attention, care of",
    "ext. / dept. / approx.": "extension, department, approximately",
    "P.O. Box / ZIP code / postcode": "P O box, zip code, postcode",
    "N/A / TBC": "N A, T B C",
    "HR / IT / R&D": "H R, I T, R and D",
    "FAQ / T&C": "F A Q, terms and conditions",
    "ID / PIN / OTP": "I D, pin, O T P",
    "VAT / GST": "vat, G S T",
    "NOT / EXCEPT": "not, except",
    "record — record a profit": "to record",
    "present — present findings; present an award": "to present",
    "resume — hồ sơ xin việc; phát âm khác": "résumé",
    "minute — meeting minutes; minute (adj) rất nhỏ": "meeting minutes",
    "associate — associate a brand with quality": "to associate",
    "associate — sales associate": "sales associate",
    "compound — compound interest; compound a problem": "compound interest, to compound",
    "conversion (chuyển loại)": "a request, to request",
    "V + N / N + N": "delivery confirmation, customer service",
    "V-ing / V3 + N": "processing fee, revised schedule",
    "Dấu gạch nối và nghĩa": "a well-known brand",
    "Danh từ ghép số nhiều": "passers-by, editors-in-chief",
    "Chính tả khi thêm hậu tố": "apply, application, refer, referral",
}


def spoken_text(card):
    term = card["term"]
    if term == "delegate" and card["chapterCodes"][0] == "25":
        return "a delegate"
    if term in READ_AS:
        return READ_AS[term]
    if card["chapterCodes"][0] == "32J":
        return re.split(r"[ ;/]", card["example"])[0]
    head = term.split(" — ")[0]
    head = re.sub(r"\s*\((?:n|adj|adv|v)(?:/(?:n|adj|adv|v|V3))?\)$", "", head)
    head = re.sub(r"\s*\+ (?:N/)?V(?:-ing|2)?", "", head)
    head = head.replace("...", "").replace("?", "").strip(" .").replace("(", " ").replace(")", "")
    head = re.sub(r"\bvs\b", "versus", head)
    head = re.sub(r"\b[A-Z]{2,}\b", lambda match: " ".join(match[0]), head)
    head = re.sub(r"\s*/\s*", ", ", head.replace("’", "'"))
    return " ".join(head.split())


def filename(text):
    digest = sha256(f"{MODEL_SHA}/{SPEAKER}/1.09/{text}".encode()).hexdigest()
    return digest[:20] + ".mp3"


def transcribe(phonemizer, text):
    if text in IPA_DISPLAY:
        return '/' + IPA_DISPLAY[text] + '/'
    phones = phonemizer.phonemize("en-us", text)
    ipa = unicodedata.normalize("NFC", " ".join("".join(row) for row in phones)).strip(" .")
    ipa = ipa.replace("ᵻ", "ɪ").replace("ɐ", "ə").replace("ɜːɹ", "ɝ").replace("ɜː", "ɝ")
    ipa = PHONES.get(text, ipa).replace("ɜː", "ɝ")
    # Move word-initial onset consonants inside the stressed syllable.
    ipa = re.sub(r"(?<!\S)([pbtdkɡfvθðszʃʒhmnŋlɹjw]+)([ˈˌ])", r"\2\1", ipa)
    return "/" + re.sub(r"[,?:]\s*", " | ", ipa).strip(" |") + "/"


def start_worker():
    global engine
    sys.path.insert(0, str(CACHE))
    from onnxruntime import InferenceSession, SessionOptions
    from piper import PiperVoice
    from piper.config import PiperConfig

    options = SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    config = PiperConfig.from_dict(json.loads(VOICE.with_suffix(".onnx.json").read_bytes()))
    engine = PiperVoice(session=InferenceSession(str(VOICE), sess_options=options,
                        providers=["CPUExecutionProvider"]), config=config)
    assert config.sample_rate == RATE and config.espeak_voice == "en-us"


def render(texts):
    import numpy as np
    from imageio_ffmpeg import get_ffmpeg_exe
    from piper import SynthesisConfig

    config = SynthesisConfig(speaker_id=SPEAKER, length_scale=1.09)
    raw = bytearray()
    args = [get_ffmpeg_exe(), "-loglevel", "error", "-y", "-f", "s16le",
            "-ar", str(RATE), "-ac", "1", "-i", "pipe:0"]
    for text in texts:
        spoken = "[[" + PHONES[text] + "]]" if text in PHONES else text
        wave = np.concatenate([x.audio_float_array for x in engine.synthesize(spoken, syn_config=config)])
        peak = np.max(np.abs(wave))
        if not np.isfinite(peak) or peak < .005 or len(wave) < RATE * .12:
            raise ValueError(f"No usable signal for {text!r}")
        pcm = np.pad((wave / peak * 24576).astype("<i2"), (RATE // 10, RATE // 5)).tobytes()
        args += ["-ss", f"{len(raw)/(2*RATE):.8f}", "-t", f"{len(pcm)/(2*RATE):.8f}",
                 "-c:a", "libmp3lame", "-b:a", "56k", "-threads", "1", "-map_metadata", "-1",
                 str(AUDIO / filename(text))]
        raw.extend(pcm)
    if raw:
        subprocess.run(args, input=raw, check=True)
    return len(texts)


def main():
    if hash_file(VOICE) != MODEL_SHA or hash_file(VOICE.with_suffix(".onnx.json")) != CONFIG_SHA:
        raise ValueError("Unexpected Piper model or config")
    AUDIO.mkdir(parents=True, exist_ok=True)
    texts = sorted({spoken_text(card) for file in (ROOT / "public/study/vocab").glob("*.json")
                    for card in json.loads(file.read_bytes())})
    pending = [t for t in texts if t in PHONES or not (AUDIO / filename(t)).exists() or "--force" in sys.argv]
    print(f"{len(texts)} pronunciations, rendering {len(pending)}", flush=True)
    with ProcessPoolExecutor(max_workers=4, initializer=start_worker) as pool:
        done = 0
        for n in pool.map(render, [pending[i:i+16] for i in range(0, len(pending), 16)]):
            done += n
            if done % 256 == 0 or done == len(pending):
                print(done, flush=True)


if __name__ == "__main__":
    main()
