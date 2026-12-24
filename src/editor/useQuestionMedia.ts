import { useEffect, useRef, useState } from 'react';
import type { Question } from '../domain';
import type { TranslationKey } from '../i18n';
import { ImageFileError, imageFileToDataUrl } from '../media/imageFile';
import type { Quiz } from '../quiz/quizSchema';
import { useNotify } from '../ui/notify/NotifyProvider';
import type { EditorText, EditorTextKey } from './editorText';
import { linkKind, type Intake, type IntakeResult } from './mediaIntake';
import { withImage, withNewClip, withYouTube } from './mediaPatch';
import { embedImage, probeLink } from './linkProbe';

type Options = {
  /** The quiz as it is now, for work that finishes later. */
  latestQuiz: () => Quiz;
  setQuiz: (update: (quiz: Quiz) => Quiz) => void;
  breakHistoryGroup: () => void;
  offerUndo: (message: string, tone: 'success') => void;
  uploadClip: (questionId: string, file: File, newClip: boolean) => Promise<boolean>;
  t: (key: TranslationKey) => string;
  tx: EditorText;
};

export type QuestionMedia = ReturnType<typeof useQuestionMedia>;

/** Fills a question's picture and clip from files and links, wherever they came from. */
export function useQuestionMedia({ latestQuiz, setQuiz, breakHistoryGroup, offerUndo, uploadClip, t, tx }: Options) {
  const notify = useNotify();
  /** Linked pictures whose site would not let them be copied into the quiz. */
  const [keptLinks, setKeptLinks] = useState<ReadonlySet<string>>(new Set());

  // A link can be checked for seconds: the author may save meanwhile (`settled`), or leave the editor.
  const running = useRef(new Set<Promise<unknown>>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const find = (id: string) => latestQuiz().questions.find((question) => question.id === id);
  const change = (id: string, update: (question: Question) => Question) =>
    setQuiz((quiz) => ({ ...quiz, questions: quiz.questions.map((question) => question.id === id ? update(question) : question) }));
  const put = (id: string, update: (question: Question) => Question, message: EditorTextKey) => {
    // After the editor is closed, the quiz being edited and its history are somebody else's.
    if (!alive.current || !find(id)) return;
    breakHistoryGroup();
    change(id, update);
    offerUndo(tx(message), 'success');
  };
  const fail = (message: string) => notify.show({ id: 'media-intake', message, tone: 'error' });

  /** The picture behind a link as a Data URL; a link that cannot be copied is remembered, so the card can say so. */
  const copyOf = async (url: string) => {
    const data = await embedImage(url);
    if (!data) setKeptLinks((previous) => new Set(previous).add(url));
    return data;
  };

  const copyIntoQuestion = async (id: string, url: string) => {
    if (!/^https?:\/\//i.test(url) || keptLinks.has(url)) return;
    const data = await copyOf(url);
    // The copy replaces the link only while the question still shows it.
    if (!alive.current || !data || find(id)?.imageUrl !== url) return;
    breakHistoryGroup();
    change(id, (question) => question.imageUrl === url ? { ...question, imageUrl: data } : question);
  };

  const addLink = async (id: string, url: string) => {
    const guess = linkKind(url);
    if (guess === 'youtube') return put(id, (question) => withYouTube(withNewClip(question, 'youtube'), url), 'intakeClipAdded');
    if (/^data:image\//i.test(url)) return put(id, (question) => withImage(question, url), 'intakeImageAdded');
    if (/^data:/i.test(url)) return put(id, (question) => ({ ...withNewClip(question, 'base64'), audioUrl: url }), 'intakeClipAdded');
    // Asking the server can take seconds, in which nothing else would show that the link arrived.
    notify.show({ id: 'media-intake', message: tx('intakeChecking') });
    const kind = await probeLink(url, guess);
    const copy = kind === 'image' ? await copyOf(url) : null;
    if (!alive.current) return;
    notify.dismiss('media-intake');
    if (!kind) return fail(tx('intakeNotMedia'));
    if (kind === 'clip') return put(id, (question) => ({ ...withNewClip(question, 'url'), audioUrl: url }), 'intakeClipAdded');
    put(id, (question) => withImage(question, copy ?? url), 'intakeImageAdded');
  };

  /** A picture file into the question as it is by then; resolves with why it was refused. */
  const placeImageFile = async (file: File, done: (data: string) => void): Promise<TranslationKey | null> => {
    try {
      done(await imageFileToDataUrl(file));
      return null;
    } catch (error) {
      const code = error instanceof ImageFileError ? error.code : 'read';
      return code === 'type' ? 'imageNotImage' : code === 'tooLarge' ? 'imageTooLarge' : 'imageReadError';
    }
  };

  const addOne = async (id: string, item: Intake) => {
    if (item.kind === 'link') return addLink(id, item.url);
    if (item.kind === 'clipFile') {
      breakHistoryGroup();
      if (await uploadClip(id, item.file, true)) offerUndo(tx('intakeClipAdded'), 'success');
      return;
    }
    const refused = await placeImageFile(item.file, (data) => put(id, (question) => withImage(question, data), 'intakeImageAdded'));
    if (refused) fail(t(refused));
  };

  const addAll = async (id: string, result: IntakeResult) => {
    if (!result) { fail(tx('intakeWrongFile')); return; }
    for (const item of result) await addOne(id, item);
  };

  /**
   * Work that ends later and fills a question (a picked file, a checked link): a save waits for it. Every new way of
   * filling a field asynchronously goes through here.
   */
  const track = <T,>(job: Promise<T>): Promise<T> => {
    running.current.add(job);
    void job.finally(() => running.current.delete(job));
    return job;
  };

  const add = (id: string, result: IntakeResult): Promise<void> => track(addAll(id, result));

  const embedLinkedImage = (id: string, url: string) => track(copyIntoQuestion(id, url));

  /** A picture chosen in the question's picture box, which shows the refusal itself. */
  const pickImage = (id: string, file: File) => track(placeImageFile(file, (data) => {
    if (!alive.current || !find(id)) return;
    breakHistoryGroup();
    change(id, (question) => withImage(question, data));
  }));

  /** Resolves once every file and link handed over so far is in its question, or has been refused. */
  const settled = async () => { await Promise.allSettled([...running.current]); };

  const busy = () => running.current.size > 0;

  return { add, track, settled, busy, pickImage, embedLinkedImage, keptLinks };
}
