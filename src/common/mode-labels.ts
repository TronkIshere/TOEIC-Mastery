import type { Mode } from '../storage';

export const modeLabels: Partial<Record<Mode | 'structure-study', string>> = {
  practice: 'Luyện áp dụng', 'structure-study': 'Học cấu trúc', 'structure-practice': 'Luyện cấu trúc',
  'structure-test': 'Kiểm tra cấu trúc', 'topic-test': 'Kiểm tra chủ đề', 'mixed-test': 'Kiểm tra hỗn hợp',
  'part-practice': 'Luyện theo Part', 'part-test': 'Kiểm tra theo Part', 'full-mock': 'Thi thử Listening & Reading',
};
