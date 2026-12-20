import { describe, expect, it } from 'vitest';
import { achievements } from './milestones';

const fresh = {
  learned: 0, lessonGoal: 320, days: 0, answered: 0, mastered: 0, vocabGoal: 2877,
  chapters: 0, chapterGoal: 40, bestRun: 0, exams: 0, examGoal: 20,
  topics: 0, topicGoal: 93, completed: 0, goal: 35000,
};

describe('dashboard achievements', () => {
  it('shows eight starting goals and no unearned medals', () => {
    const awards = achievements(fresh);
    expect(new Set(awards.all.map(b => b.title)).size).toBe(32);
    expect(awards.earned).toHaveLength(0);
    expect(awards.featured).toHaveLength(8);
    expect(awards.next?.title).toBe('Khởi đầu');
  });

  it('credits previous work, picks the nearest goal and highlights the highest earned tier', () => {
    const awards = achievements({ ...fresh, days: 7, mastered: 499, bestRun: 5, topics: 1, answered: 1000 });
    expect(awards.earned).toHaveLength(9);
    expect(awards.next).toMatchObject({ title: 'Trí nhớ tốt', to: '/vocabulary' });
    expect(awards.featured.map(b => b.title)).toEqual(expect.arrayContaining(['Chăm chỉ', 'Bứt phá', 'Vốn từ nền tảng']));
    expect(achievements({ ...fresh, mastered: 500 }).earned).toHaveLength(3);
  });

  it('does not award empty catalogs and handles a complete collection', () => {
    expect(achievements({ ...fresh, goal: 0, lessonGoal: 0, topicGoal: 0, chapterGoal: 0, vocabGoal: 0, examGoal: 0 }).earned).toHaveLength(0);
    const full = achievements({ ...fresh, learned: 320, days: 30, answered: 31803, mastered: 2877,
      chapters: 40, bestRun: 100, exams: 20, topics: 93, completed: fresh.goal });
    expect(full.earned).toHaveLength(32);
    expect(full.next).toBeUndefined();
  });
});
