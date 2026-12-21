import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Node } from '../content';
import { tenseFormula } from '../tense-patterns';
import { lessonPage } from './content';

const nodes: Node[] = JSON.parse(readFileSync('public/study/curriculum.json', 'utf8'));
const lessons = nodes.filter(node => node.hasLesson);

describe('public lesson content', () => {
  it('covers every lesson with a pattern, usage, recognition cues and two bilingual examples', () => {
    expect(lessons).toHaveLength(364);
    const cues = new Set<string>();
    const usage = new Set<string>();
    for (const node of lessons) {
      const page = lessonPage(node.code || node.id);
      const brief = page.brief;
      if (!brief) throw new Error(`Missing brief in ${node.title}`);
      expect(brief.nodeId).toBe(node.id);
      expect(brief.pattern?.trim() || tenseFormula(node.code)?.forms.length, node.title).toBeTruthy();
      expect(brief.usage.trim(), node.title).not.toBe('');
      expect(brief.cue.trim(), node.title).not.toBe('');
      cues.add(brief.cue);
      usage.add(brief.usage);
      expect(brief.examples, node.title).toHaveLength(2);
      expect(brief.examples[0].en).not.toBe(brief.examples[1].en);
      for (const example of brief.examples) {
        expect(example.en, node.title).toMatch(/[a-z]/i);
        expect(example.vi, node.title).toMatch(/[à-ỹ]/i);
        expect(example.vi).not.toBe(example.en);
      }
      if (node.code) expect(lessonPage(node.id).brief).toEqual(brief);
    }
    expect(cues.size).toBe(lessons.length);
    expect(usage.size).toBe(lessons.length);
  });

  it('keeps navigation headings free of unrelated lesson details', () => {
    for (const node of nodes.filter(node => !node.hasLesson)) {
      expect(lessonPage(node.id).brief, node.title).toBeUndefined();
    }
  });
});
