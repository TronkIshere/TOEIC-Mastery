type Milestones = {
  learned: number; lessonGoal: number; days: number; answered: number; mastered: number; vocabGoal: number;
  chapters: number; chapterGoal: number; bestRun: number; exams: number; examGoal: number;
  topics: number; topicGoal: number; completed: number; goal: number;
};

function track(value: number, unit: string, to: string, levels: [number, string][]) {
  return levels.filter(([goal]) => goal > 0).map(([goal, title]) => ({
    title, value, goal, unit, to, earned: value >= goal,
  }));
}

export function achievements(s: Milestones) {
  const groups = {
    lessons: track(s.learned, 'bài đã học', '/learn', [
      [1, 'Khởi đầu'], [10, 'Mười bài đầu tiên'], [50, 'Học sâu'], [s.lessonGoal, 'Trọn bộ giáo trình'],
    ]),
    streak: track(s.days, 'ngày liên tiếp', '/practice', [
      [2, 'Giữ nhịp'], [7, 'Chăm chỉ'], [14, 'Hai tuần bền bỉ'], [30, 'Thói quen 30 ngày'],
    ]),
    questions: track(s.answered, 'câu đã làm', '/practice', [
      [20, 'Khởi động'], [100, 'Cán mốc 100'], [1000, 'Bứt phá'], [10000, 'Vạn câu luyện tập'],
    ]),
    words: track(s.mastered, 'từ đã thuộc', '/vocabulary', [
      [1, 'Từ đầu tiên'], [100, 'Vốn từ nền tảng'], [500, 'Trí nhớ tốt'], [s.vocabGoal, 'Kho từ trọn vẹn'],
    ]),
    chapters: track(s.chapters, 'chương đã học', '/learn', [
      [1, 'Trọn một chương'], [5, 'Nắm nền tảng'], [10, 'Vững ngữ pháp'], [s.chapterGoal, 'Bậc thầy ngữ pháp'],
    ]),
    accuracy: track(s.bestRun, 'câu đúng liên tiếp', '/practice', [
      [5, 'Vào guồng'], [10, 'Đúng cả mười'], [25, 'Tập trung cao độ'], [100, 'Chính xác'],
    ]),
    exams: track(s.exams, 'đề làm đủ câu', '/mocks', [
      [1, 'Về đích lần đầu'], [5, 'Quen phòng thi'], [10, 'Bản lĩnh phòng thi'], [s.examGoal, 'Chinh phục TOEIC'],
    ]),
    mastery: [
      ...track(s.topics, 'chuyên đề hoàn tất', '/practice', [
        [1, 'Chinh phục chuyên đề'], [10, 'Mười chuyên đề'], [s.topicGoal, 'Trọn bộ chuyên đề'],
      ]),
      ...track(s.completed, 'mục trên toàn web', '/', [[s.goal, 'Hoàn thành toàn bộ']]),
    ],
  };
  const tracks = Object.entries(groups).map(([key, levels]) =>
    levels.map((level, index) => ({ ...level, group: key as keyof typeof groups, tier: index + 1 })));
  const all = tracks.flat();
  const earned = all.filter(b => b.earned);
  const pending = all.filter(b => !b.earned);
  const featured = tracks.flatMap(levels => levels.findLast(b => b.earned) ?? levels[0] ?? []);
  const next = pending.reduce<typeof pending[number] | undefined>((best, b) =>
    !best || b.value / b.goal > best.value / best.goal ? b : best, undefined);
  return { all, earned, pending, featured, next };
}
