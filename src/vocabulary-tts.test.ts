import { afterEach, expect, it, vi } from 'vitest';
import { playPronunciation } from './vocabulary-tts';

const card = { id: 'word', text: 'applicant', audio: 'study/audio/vocab/1234567890abcdef1234.mp3' };

function setup() {
  const audio = {
    play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), removeAttribute: vi.fn(), load: vi.fn(),
    playbackRate: 1, onended: undefined as (() => void) | undefined,
    onerror: undefined as (() => void) | undefined,
  };
  const speech = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [{ localService: true, lang: 'en_GB' }] };
  class Utterance {
    text: string;
    constructor(text: string) { this.text = text; }
  }
  vi.stubGlobal('Audio', class { constructor() { return audio; } });
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('window', { speechSynthesis: speech, SpeechSynthesisUtterance: Utterance, setTimeout, clearTimeout });
  return { audio, speech, ended: vi.fn(), notice: vi.fn() };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('stops an MP3 without starting speech or completing a newer request', () => {
  const { audio, speech, ended, notice } = setup();
  const stop = playPronunciation(card, 'recording', .75, ended, notice);
  expect(audio.playbackRate).toBe(.75);
  const lateError = audio.onerror;
  stop();
  lateError?.();
  expect(audio.pause).toHaveBeenCalled();
  expect(speech.speak).not.toHaveBeenCalled();
  expect(ended).not.toHaveBeenCalled();
});

it('speaks the clean text using the selected local voice', () => {
  const { speech, ended, notice } = setup();
  playPronunciation(card, 'en-GB', 1.25, ended, notice);
  const phrase = speech.speak.mock.calls[0][0];
  expect(phrase).toMatchObject({ text: 'applicant', lang: 'en-GB', rate: 1.25, voice: { lang: 'en_GB' } });
  phrase.onstart();
  phrase.onend();
  expect(ended).toHaveBeenCalledOnce();
});

it('falls back to the MP3 when the requested voice is unavailable', () => {
  const { audio, speech, ended, notice } = setup();
  playPronunciation(card, 'en-US', 1, ended, notice);
  expect(speech.speak).not.toHaveBeenCalled();
  expect(audio.play).toHaveBeenCalledOnce();
  audio.onerror?.();
  expect(ended).toHaveBeenCalledWith(expect.any(String));
});

it('falls back once if the speech engine does not start', () => {
  vi.useFakeTimers();
  const { audio, speech, ended, notice } = setup();
  playPronunciation(card, 'en-GB', 1, ended, notice);
  vi.advanceTimersByTime(4000);
  expect(speech.cancel).toHaveBeenCalledOnce();
  expect(audio.play).toHaveBeenCalledOnce();
  audio.onended?.();
  expect(ended).toHaveBeenCalledOnce();
});
