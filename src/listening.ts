import { assetUrl } from './content';
import type { ExamPack } from './content';

export type ListeningMedia = {
  audio: HTMLAudioElement;
  sample: HTMLAudioElement;
  cues: ExamPack['cues'];
  listeningMs: number;
  urls: Record<string, string>;
  dispose: () => void;
  cleanup?: number;
};
export const listeningSessions = new Map<string, ListeningMedia>();

function checkDuration(audio: HTMLAudioElement, expected?: number) {
  return new Promise<void>((resolve, reject) => {
    function done(error?: Error) {
      clearTimeout(timeout);
      audio.removeEventListener('loadedmetadata', loaded);
      audio.removeEventListener('error', failed);
      if (error) reject(error);
      else resolve();
    }
    function loaded() {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0 || (expected && Math.abs(audio.duration * 1000 - expected) > 1000)) {
        done(new Error('Thời lượng bản ghi không khớp dữ liệu đề thi.'));
      } else done();
    }
    function failed() { done(new Error('Trình duyệt không đọc được bản ghi.')); }
    const timeout = window.setTimeout(failed, 8000);
    audio.addEventListener('loadedmetadata', loaded, { once: true });
    audio.addEventListener('error', failed, { once: true });
    if (audio.readyState >= 1) loaded();
  });
}

export async function loadListening(exam: ExamPack): Promise<ListeningMedia> {
  const urls: Record<string, string> = {};
  const audio = new Audio();
  const sample = new Audio();
  function dispose() {
    for (const player of [audio, sample]) { player.pause(); player.removeAttribute('src'); player.load(); }
    for (const url of Object.values(urls)) URL.revokeObjectURL(url);
  }
  try {
    for (const asset of exam.assets) {
      const response = await fetch(`${assetUrl(asset.path)}?v=${asset.sha256}`);
      if (!response.ok) throw new Error(`Không tải được tài nguyên ${asset.path}.`);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength !== asset.bytes) throw new Error(`Sai kích thước tệp ${asset.path}.`);
      const hash = await crypto.subtle.digest('SHA-256', buffer);
      const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      if (hex !== asset.sha256) throw new Error(`Sai mã xác minh tệp ${asset.path}.`);
      urls[asset.path] = URL.createObjectURL(new Blob([buffer], { type: asset.mime }));
      if (asset.mime.startsWith('image/')) {
        const image = new Image();
        image.src = urls[asset.path];
        await image.decode();
      }
    }
    audio.preload = 'auto';
    sample.preload = 'auto';
    audio.src = urls[exam.audioPath];
    sample.src = urls[exam.samplePath];
    await Promise.all([checkDuration(audio, exam.listeningMs), checkDuration(sample)]);
    return { audio, sample, urls, cues: exam.cues, listeningMs: exam.listeningMs, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
