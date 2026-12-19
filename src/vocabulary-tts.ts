import { useEffect, useRef, useState } from 'react';
import { assetUrl } from './content';

type SpeechRequest = {
  id: string;
  text: string;
  audio?: string;
};

export type VoiceMode = 'recording' | 'en-US' | 'en-GB';

export function playPronunciation(
  { text, audio }: SpeechRequest, mode: VoiceMode, rate: number,
  ended: (error?: string) => void, notice: (message: string) => void,
) {
  let stopped = false;
  let player: HTMLAudioElement | undefined;
  let speech: SpeechSynthesisUtterance | undefined;
  let timer: number | undefined;
  let triedSpeech = false;

  function stop() {
    stopped = true;
    window.clearTimeout(timer);
    if (player) {
      player.onended = player.onerror = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if (speech) {
      speech.onstart = speech.onend = speech.onerror = null;
      window.speechSynthesis.cancel();
      speech = undefined;
    }
  }

  function finish(error?: string) {
    if (stopped) return;
    stop();
    ended(error);
  }

  function fallback() {
    if (stopped) return;
    if (!player && audio) {
      notice('Không có giọng phù hợp trên thiết bị. Đang dùng bản ghi Mỹ.');
      recording(audio);
    } else if (!triedSpeech) {
      notice('Không tải được bản ghi. Đang dùng giọng trên thiết bị.');
      speak();
    } else {
      finish('Không phát được âm thanh. Hãy kiểm tra kết nối hoặc giọng tiếng Anh trên thiết bị.');
    }
  }

  function recording(path: string) {
    const clip = new Audio(assetUrl(path));
    player = clip;
    clip.playbackRate = rate;
    clip.onended = () => finish();
    const failed = () => {
      if (stopped || !clip.onerror) return;
      clip.onerror = clip.onended = null;
      fallback();
    };
    clip.onerror = failed;
    void clip.play().catch(failed);
  }

  function speak() {
    triedSpeech = true;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return fallback();
    const synth = window.speechSynthesis;
    const lang = mode === 'recording' ? 'en-US' : mode;
    const voices = synth.getVoices();
    const voice = voices.find(v => v.localService && v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
    if (voices.length && !voice) return fallback();
    const phrase = new SpeechSynthesisUtterance(text);
    speech = phrase;
    phrase.lang = lang;
    if (voice) phrase.voice = voice;
    phrase.rate = rate;
    phrase.onend = () => finish();
    phrase.onstart = () => window.clearTimeout(timer);
    phrase.onerror = () => {
      window.clearTimeout(timer);
      speech = undefined;
      fallback();
    };
    timer = window.setTimeout(() => {
      phrase.onerror = phrase.onend = phrase.onstart = null;
      synth.cancel();
      speech = undefined;
      fallback();
    }, 3500);
    synth.speak(phrase);
  }

  if (mode === 'recording' && audio) recording(audio);
  else speak();
  return stop;
}

export function useVocabularyTts(scope: string) {
  const [playing, setPlaying] = useState<string>();
  const [notice, setNotice] = useState('');
  const [voice, setVoice] = useState<VoiceMode>('recording');
  const [rate, setRate] = useState(1);
  const cancel = useRef<() => void>(undefined);
  useEffect(() => {
    setPlaying(undefined);
    setNotice('');
    return () => cancel.current?.();
  }, [scope, voice, rate]);

  function toggle(request: SpeechRequest) {
    cancel.current?.();
    setNotice('');
    if (playing === request.id) {
      setPlaying(undefined);
      return;
    }
    setPlaying(request.id);
    cancel.current = playPronunciation(request, voice, rate, error => {
      setPlaying(undefined);
      if (error) setNotice(error);
    }, setNotice);
  }

  return { playing, notice, voice, setVoice, rate, setRate, toggle };
}
