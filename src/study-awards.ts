import { catalogTotals, type Catalog, type Node } from './content';
import { curriculumProgress, learningRecords, longestStreak, summarizeLearning, topicProgress } from './learning-stats';
import { achievements } from './milestones';
import { db, isMastered, type Attempt, type StudyChange } from './storage';

export function progressSeries(progress: ReturnType<typeof topicProgress>, learned: number, lessonGoal: number, mastered: number, vocabGoal: number) {
  const { practice, tests, practiceGoal, testGoal, extra, extraGoal, examQuestions, examGoal } = progress;
  const series = [
    { label: 'Câu luyện', value: practice, goal: practiceGoal, color: 'bg-brand', to: '/practice' },
    { label: 'Câu kiểm tra', value: tests, goal: testGoal, color: 'bg-good', to: '/tests' },
    { label: 'Từ vựng đã thuộc', value: mastered, goal: vocabGoal, color: 'bg-violet-500', to: '/vocabulary' },
    { label: 'Bài đã học xong', value: learned, goal: lessonGoal, color: 'bg-sky-500', to: '/learn' },
    { label: 'Câu thi thử', value: examQuestions, goal: examGoal, color: 'bg-amber-500', to: '/mocks' },
    { label: 'Câu bổ sung', value: extra, goal: extraGoal, color: 'bg-rose-500', to: '/practice' },
  ];
  const total = series.reduce((sum, row) => sum + row.goal, 0);
  const completed = series.reduce((sum, row) => sum + row.value, 0);
  return { series, total, completed, answered: practice + tests + extra + examQuestions };
}

export function studyAwards(catalog: Catalog, curriculum: ReturnType<typeof curriculumProgress>,
  coverage: ReturnType<typeof topicProgress>, history: ReturnType<typeof summarizeLearning>,
  summary: ReturnType<typeof progressSeries>, mastered: number) {
  return achievements({
    learned: curriculum.learned, lessonGoal: curriculum.total, days: longestStreak(history.daily),
    answered: summary.answered, mastered, vocabGoal: catalog.vocabCount ?? 0,
    chapters: curriculum.chapters.filter(c => !c.left).length, chapterGoal: curriculum.chapters.length,
    bestRun: history.bestRun, exams: coverage.finishedExams, examGoal: catalogTotals(catalog).mocks,
    topics: coverage.complete, topicGoal: coverage.topics, completed: summary.completed, goal: summary.total,
  });
}

export type EarnedBadge = ReturnType<typeof achievements>['earned'][number];

export async function unlockedBy(change: StudyChange, catalog: Catalog, nodes: Node[]) {
  const [lessons, words] = await Promise.all([db.lessons.toArray(), db.lexemes.toArray()]);
  const completed = new Set(lessons.filter(l => l.completed).map(l => l.id));
  const known = new Set(words.filter(isMastered).map(w => w.id));
  if (change.kind === 'word') known.add(change.id);
  if (change.kind === 'lessons') for (const id of change.ids) completed.add(id);
  const curriculum = curriculumProgress(nodes, completed);
  const vocabGoal = catalog.vocabCount ?? 0;

  // A lesson or word only needs the question history at the final whole-site milestone.
  const needsHistory = change.kind === 'grade' || (curriculum.learned === curriculum.total && known.size >= vocabGoal);
  const attempts = needsHistory ? await learningRecords() : [];

  function earned(progress: typeof curriculum, wordCount: number, current?: Attempt) {
    const rows = current ? attempts.map(a => {
      if (a.id !== current.id) return a;
      const results = Object.fromEntries(Object.keys(current.results).map(id => [id, a.results[id] ?? current.results[id]]));
      return { ...current, results };
    }) : attempts;
    const coverage = topicProgress(catalog, rows);
    const history = summarizeLearning(rows, [], 'study');
    const mastered = Math.min(wordCount, vocabGoal);
    const summary = progressSeries(coverage, progress.learned, progress.total, mastered, vocabGoal);
    return studyAwards(catalog, progress, coverage, history, summary, mastered).earned;
  }

  const after = earned(curriculum, known.size, change.kind === 'grade' ? change.after : undefined);
  if (change.kind === 'word') known.delete(change.id);
  if (change.kind === 'lessons') for (const id of change.ids) completed.delete(id);
  const before = earned(change.kind === 'lessons' ? curriculumProgress(nodes, completed) : curriculum,
    known.size, change.kind === 'grade' ? change.before : undefined);
  return after.filter(b => !before.some(previous => previous.title === b.title));
}
