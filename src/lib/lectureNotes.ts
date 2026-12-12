import type { Lang } from '../types';

export interface ParsedLecture {
  subject: string;
  topic: string;
  notes: string[];
  homework: string;
}

const SUBJECT_RULES: { label: string; re: RegExp }[] = [
  { label: 'Maths', re: /\b(?:maths?|mathematics|ganit|ganitam|fractions?|algebra|geometry|decimals?|multiplication|division)\b/i },
  { label: 'Science', re: /\b(?:science|vigyan|vignanam|photosynthesis|plants?|atoms?|energy|physics|chemistry|biology)\b/i },
  { label: 'English', re: /\b(?:english|grammar|nouns?|verbs?|tenses?|poem|essay)\b/i },
  { label: 'Hindi', re: /\b(?:hindi|vyakaran|kavita|kahani)\b/i },
  { label: 'Telugu', re: /\b(?:telugu|padya|padyam)\b/i },
  { label: 'Social', re: /\b(?:social|history|geography|civics|samajik)\b/i },
  { label: 'EVS', re: /\b(?:evs|environment|water|pollution)\b/i },
];

const HOMEWORK_RE =
  /\b(?:homework|home\s*work|hw|ghar\s*kaam|gharkaam|assignment|exercise|solve|practice|revise|memorise|memorize|learn|write|read|complete|page\s*\d+|questions?\s*\d+)\b/i;

/**
 * Splits a teacher's spoken class wrap-up into Subject, Topic, Key Notes, and Daily Homework.
 * Works deterministically offline on Hinglish, Tenglish, and English speech transcripts.
 */
export function parseLectureTranscript(raw: string): ParsedLecture {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { subject: 'General', topic: '', notes: [], homework: '' };
  }

  let subject = 'General';
  for (const rule of SUBJECT_RULES) {
    if (rule.re.test(cleaned)) {
      subject = rule.label;
      break;
    }
  }

  // Split by sentence punctuation or explicit "homework:" / "gharkaam:" markers
  const normalized = cleaned.replace(/\b(homework|home\s*work|hw|ghar\s*kaam|gharkaam)\s*[:,-]?\s*/gi, '. Homework: ');
  const parts = normalized
    .split(/(?<=[.!?])\s+|\s*\n+\s*/)
    .map((s) => s.replace(/^[.\s]+|[.\s]+$/g, '').trim())
    .filter(Boolean);

  const hwParts: string[] = [];
  const noteParts: string[] = [];

  for (const p of parts) {
    if (HOMEWORK_RE.test(p)) {
      hwParts.push(p.replace(/^homework\s*:\s*/i, '').trim());
    } else {
      noteParts.push(p);
    }
  }

  const topicSource = noteParts[0] ?? hwParts[0] ?? cleaned;
  const topic = topicSource.length > 72 ? `${topicSource.slice(0, 69).trim()}…` : topicSource;

  return {
    subject,
    topic,
    notes: noteParts,
    homework: hwParts.join('. '),
  };
}

export function composeHomeworkMessage(opts: {
  classLabel: string;
  subject: string;
  topic: string;
  homework: string;
  lang: Lang;
  date: string;
}): string {
  const cls = opts.classLabel || '-';
  const sub = opts.subject || 'Class';
  const topic = opts.topic || 'Today’s lesson';
  const hw = opts.homework || 'Revise today’s class notes.';

  switch (opts.lang) {
    case 'hi':
      return `नमस्ते। कक्षा ${cls} (${opts.date}) - ${sub}: आज "${topic}" पढ़ाया गया। गृहकार्य (Homework): ${hw} - कक्षा अध्यापक`;
    case 'te':
      return `నమస్కారం. ${cls} తరగతి (${opts.date}) - ${sub}: ఈ రోజు "${topic}" బోధించబడింది. హోంవర్క్: ${hw} - క్లాస్ టీచర్`;
    default:
      return `Dear Parent, Class ${cls} (${opts.date}) - ${sub}: Today we covered "${topic}". Homework: ${hw} - Class Teacher`;
  }
}

export const SAMPLE_LECTURE_SCRIPT =
  'Class 6A Maths: Today we covered Fractions, addition and subtraction of like denominators. Remember to always keep the denominator same and add only the numerators. Homework: Solve Exercise 4.2 questions 1 to 5 in your notebook.';
