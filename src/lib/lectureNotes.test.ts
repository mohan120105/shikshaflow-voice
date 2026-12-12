import { describe, expect, it } from 'vitest';
import { composeHomeworkMessage, parseLectureTranscript, SAMPLE_LECTURE_SCRIPT } from './lectureNotes';

describe('lectureNotes', () => {
  it('extracts subject, topic, notes, and homework from spoken wrap-up', () => {
    const parsed = parseLectureTranscript(SAMPLE_LECTURE_SCRIPT);
    expect(parsed.subject).toBe('Maths');
    expect(parsed.topic).toContain('Fractions');
    expect(parsed.notes.length).toBeGreaterThanOrEqual(2);
    expect(parsed.homework).toContain('Exercise 4.2 questions 1 to 5');
  });

  it('handles Hinglish homework phrases', () => {
    const parsed = parseLectureTranscript('Aaj Science mein Photosynthesis padhaya. Gharkaam: diagram draw karke laana hai.');
    expect(parsed.subject).toBe('Science');
    expect(parsed.homework).toContain('diagram draw karke laana hai');
  });

  it('composes bilingual homework broadcast messages', () => {
    const hi = composeHomeworkMessage({
      classLabel: '6A',
      subject: 'Maths',
      topic: 'Fractions',
      homework: 'Ex 4.2 Q1-5',
      lang: 'hi',
      date: '12-12-2026',
    });
    expect(hi).toContain('कक्षा 6A');
    expect(hi).toContain('Ex 4.2 Q1-5');

    const te = composeHomeworkMessage({
      classLabel: '6A',
      subject: 'Maths',
      topic: 'Fractions',
      homework: 'Ex 4.2 Q1-5',
      lang: 'te',
      date: '12-12-2026',
    });
    expect(te).toContain('6A తరగతి');
    expect(te).toContain('హోంవర్క్');
  });
});
