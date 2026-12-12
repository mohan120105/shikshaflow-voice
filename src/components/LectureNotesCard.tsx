import { useState } from 'react';
import { BookOpenCheck, Check, LoaderCircle, Mic, Play, Send, Sparkles, Square, TriangleAlert } from 'lucide-react';
import { toISODate } from '../lib/dates';
import { composeHomeworkMessage, parseLectureTranscript, SAMPLE_LECTURE_SCRIPT } from '../lib/lectureNotes';
import type { ShikshaStore } from '../store/useShikshaStore';
import { LANG_LABEL, SMS_TAB, type Lang } from '../types';
import { useVoice } from '../voice/useVoice';

/**
 * Mobile Lecture Recorder -> Structured Notes & Daily Homework -> Parent Broadcast.
 * Teachers record a quick wrap-up on their phone; ShikshaFlow extracts Subject, Topic,
 * Notes, and Homework, logs it to Daily_Diary, and queues parent WhatsApp/SMS messages.
 */
export function LectureNotesCard({
  store,
  onLoggedToDiary,
}: {
  store: ShikshaStore;
  onLoggedToDiary: () => void;
}) {
  const { settings, workbook } = store;
  const [rawText, setRawText] = useState('');
  const [subject, setSubject] = useState('General');
  const [topic, setTopic] = useState('');
  const [notesText, setNotesText] = useState('');
  const [homework, setHomework] = useState('');
  const [msgLang, setMsgLang] = useState<Lang>(settings.smsLang === 'auto' ? 'hi' : settings.smsLang);
  const [queuedCount, setQueuedCount] = useState<number | null>(null);

  const applyTranscript = (text: string): void => {
    setRawText(text);
    const parsed = parseLectureTranscript(text);
    setSubject(parsed.subject);
    setTopic(parsed.topic);
    setNotesText(parsed.notes.join('\n'));
    setHomework(parsed.homework);
    setQueuedCount(null);
  };

  const voice = useVoice({
    wisprKey: settings.wisprKey,
    micLang: settings.micLang,
    onText: (text) => {
      const combined = rawText ? `${rawText.trim()} ${text}`.trim() : text;
      applyTranscript(combined);
    },
  });

  const today = toISODate(new Date()).split('-').reverse().join('-');
  const previewMsg = composeHomeworkMessage({
    classLabel: workbook.classLabel || '6A',
    subject,
    topic,
    homework,
    lang: msgLang,
    date: today,
  });

  const handleSaveDiary = (): void => {
    if (!topic.trim() && !homework.trim()) return;
    const summary = `${subject}: ${topic || 'Class lecture'}${homework ? `. Homework: ${homework}` : ''}`;
    void store.runAgent(`Period 1 Class ${workbook.classLabel || '6A'}: ${summary}`, { noiseDb: 36, confidence: null });
    onLoggedToDiary();
  };

  const handleBroadcastHomework = (): void => {
    const count = store.queueClassBroadcast(previewMsg, msgLang, `${subject} Homework`);
    if (count > 0) {
      setQueuedCount(count);
      store.setActiveTab(SMS_TAB);
    }
  };

  return (
    <div className="space-y-3">
      <section className="card p-4" aria-label="Lecture recorder">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <BookOpenCheck size={18} aria-hidden />
              Lecture Notes &amp; Daily Homework
            </h2>
            <p className="text-xs text-slate-600">
              Record a quick class wrap-up on mobile → get structured notes + parent homework messages.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              voice.engine === 'wispr' ? 'bg-confirm-soft text-confirm-dark' : 'bg-warn-soft text-amber-900'
            }`}
          >
            <Sparkles size={12} aria-hidden />
            {voice.engine === 'wispr' ? 'Wispr Flow' : 'Voice / Dictate'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={voice.toggle}
            disabled={voice.engine === 'none' || voice.phase === 'transcribing'}
            className={`btn-primary flex-1 ${voice.phase === 'listening' ? 'bg-danger hover:bg-danger-dark' : ''}`}
          >
            {voice.phase === 'transcribing' ? (
              <LoaderCircle size={18} className="animate-spin" aria-hidden />
            ) : voice.phase === 'listening' ? (
              <Square size={18} aria-hidden />
            ) : (
              <Mic size={18} aria-hidden />
            )}
            {voice.phase === 'transcribing'
              ? 'Transcribing…'
              : voice.phase === 'listening'
                ? 'Stop Recording'
                : 'Start Recording Lecture'}
          </button>
          <button
            type="button"
            onClick={() => applyTranscript(SAMPLE_LECTURE_SCRIPT)}
            className="btn-ghost"
            title="Load a sample Maths lecture + homework transcript"
          >
            <Play size={16} aria-hidden />
            Sample lecture
          </button>
        </div>

        {voice.interim && <p className="mt-2 text-xs italic text-slate-500">{voice.interim}</p>}
        {voice.error && (
          <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-danger-soft p-2 text-xs font-medium text-red-900" role="alert">
            <TriangleAlert size={14} className="shrink-0" aria-hidden />
            {voice.error}
          </p>
        )}

        <div className="mt-3">
          <label htmlFor="lecture-raw" className="label">
            Spoken lecture wrap-up (or dictate with Wispr Flow)
          </label>
          <textarea
            id="lecture-raw"
            rows={3}
            value={rawText}
            onChange={(e) => applyTranscript(e.target.value)}
            placeholder="e.g. “Class 6A Maths: Today we covered Fractions. Homework: Solve Exercise 4.2 questions 1 to 5.”"
            className="mt-1 w-full rounded-lg border-2 border-slate-300 p-2.5 text-sm leading-relaxed focus:border-ink"
          />
        </div>
      </section>

      {(topic || homework || rawText) && (
        <section className="card space-y-3 p-4" aria-label="Structured notes and homework">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor="lec-sub" className="label">Subject</label>
              <input
                id="lec-sub"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-sm font-semibold focus:border-ink"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="lec-topic" className="label">Topic covered</label>
              <input
                id="lec-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-sm focus:border-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lec-notes" className="label">Class Lecture Notes</label>
            <textarea
              id="lec-notes"
              rows={2}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-ink"
            />
          </div>

          <div>
            <label htmlFor="lec-hw" className="label">Daily Homework</label>
            <textarea
              id="lec-hw"
              rows={2}
              value={homework}
              onChange={(e) => setHomework(e.target.value)}
              placeholder="Homework for students…"
              className="mt-1 w-full rounded-lg border-2 border-indigo-200 bg-ink-soft/20 p-2.5 text-sm font-medium focus:border-ink"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="label">Parent Broadcast Preview</span>
              <select
                aria-label="Broadcast language"
                value={msgLang}
                onChange={(e) => setMsgLang(e.target.value as Lang)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
              >
                <option value="hi">{LANG_LABEL.hi}</option>
                <option value="te">{LANG_LABEL.te}</option>
                <option value="en">{LANG_LABEL.en}</option>
              </select>
            </div>
            <p lang={msgLang} className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {previewMsg}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={handleBroadcastHomework} className="btn-primary flex-1">
              <Send size={16} aria-hidden />
              Queue Homework for All Parents
            </button>
            <button type="button" onClick={handleSaveDiary} className="btn-ghost">
              <Check size={16} aria-hidden />
              Save to Daily Diary
            </button>
          </div>

          {queuedCount !== null && (
            <p className="rounded-lg bg-confirm-soft p-2 text-xs font-bold text-confirm-dark">
              Queued homework message for {queuedCount} parents! Open Menu → Parent messages (or SMS Queue tab) to send via WhatsApp/SMS.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
