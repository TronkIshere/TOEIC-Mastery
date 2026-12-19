import type { Question, Stimulus } from './content';

export const types = {
  roles: 'Gán vai trò', order: 'Sắp xếp cụm', repair: 'Sửa trật tự',
  listening: 'Nghe', reading: 'Đọc hiểu', recall: 'Nhớ nghĩa từ', blank: 'Điền chỗ trống', choice: 'Trắc nghiệm khác',
};

export function questionType(q: Question, stimulus?: Stimulus) {
  if (q.task) return q.task;
  if (q.roleTask) return 'roles';
  if (stimulus?.audio) return 'listening';
  if (stimulus?.documents?.length) return 'reading';
  if (q.type === 'lexical-recall') return 'recall';
  return /_{2,}/.test(q.stem) ? 'blank' : 'choice';
}

// Estimate workload per stimulus so the filter never splits a shared passage or recording.
export function challenge(group: Question[], stimulus?: Stimulus) {
  const q = group[0];
  if (q.roleTask) return q.roleTask.spans.length >= 4 ? 'advanced' : 'standard';
  if (q.type === 'lexical-recall') return 'basic';
  const texts = stimulus?.documents ?? [];
  const length = [q.stem, ...q.options.map(o => o.text), ...texts.map(t => t.text)]
    .join(' ').trim().split(/\s+/).length;
  if (texts.length > 1 || length >= 80 || q.task === 'repair') return 'advanced';
  if (stimulus?.audio || texts.length || length >= 23 || group.length > 1) return 'standard';
  return 'basic';
}
