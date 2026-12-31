import { useEffect, useRef, useState } from 'react';
import type { Question } from '../domain';
import type { TranslationKey } from '../i18n';
import { ImageFileError, imageFileToDataUrl } from '../media/imageFile';
import type { Quiz } from '../quiz/quizSchema';
import { useNotify } from '../ui/notify/NotifyProvider';
import type { EditorText, EditorTextKey } from './editorText';
import type { Intake, IntakeResult } from './mediaIntake';
import { withClipSource, withImage, withNewClip, withYouTube } from './mediaPatch';
import { embedImage, resolveLink } from './linkProbe';
import { readLink } from './linkService';
import { linkProblem } from './linkProblem';
import { playableCopy, wikiLinks, type WikiLink } from './wikiCopies';

type Options = {
  /** While the author is asked about a draft, the quiz is left as it is. */
  paused: boolean;
  /** The quiz as it is now, for work that finishes later. */
  latestQuiz: () => Quiz;
  setQuiz: (update: (quiz: Quiz) => Quiz) => void;
  breakHistoryGroup: () => void;
  offerUndo: (message: string, tone: 'success') => void;
  /** Stores a recording and puts it in the question, unless `wanted` says no once it is stored. Resolves whether it did. */
  uploadClip: (questionId: string, file: File, options: { newClip?: boolean; quiet?: boolean; wanted: (storedId: string) => boolean }) => Promise<boolean>;
  t: (key: TranslationKey) => string;
  tx: EditorText;
};

export type QuestionMedia = ReturnType<typeof useQuestionMedia>;

/** The two boxes of a question that files and links fill. */
type Slot = 'image' | 'clip';
const slotValue = (question: Question, slot: Slot) => slot === 'image' ? question.imageUrl ?? ''
  : JSON.stringify([question.audioSourceType, question.audioUrl, question.youtubeVideoId, question.uploadedMediaId]);
/** Puts something into one box of the question, unless the author has filled that box since it was handed over. */
type Claim = (slot: Slot, update: (question: Question) => Question) => boolean;

/** Fills a question's picture and clip from files and links, wherever they came from. */
export function useQuestionMedia({ paused, latestQuiz, setQuiz, breakHistoryGroup, offerUndo, uploadClip, t, tx }: Options) {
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

  /** Files and links are numbered as they arrive; `filled` keeps which of them last filled each box, and with what. */
  const arrived = useRef(0);
  const filled = useRef(new Map<string, { ticket: number; value: string }>());
  const find = (id: string) => latestQuiz().questions.find((question) => question.id === id);
  const change = (id: string, update: (question: Question) => Question) =>
    setQuiz((quiz) => ({ ...quiz, questions: quiz.questions.map((question) => question.id === id ? update(question) : question) }));
  /**
   * Taken when a file or link arrives. It can be ready seconds later, and by then the box may hold something newer, put
   * there by hand or by a later file or link: that stays.
   */
  const claim = (id: string): Claim => {
    const ticket = ++arrived.current;
    const before = find(id);
    return (slot, update) => {
      const now = find(id);
      // After the editor is closed, the quiz being edited and its history are somebody else's.
      if (!alive.current || !before || !now) return false;
      const key = `${id}:${slot}`;
      const held = slotValue(now, slot);
      const last = filled.current.get(key);
      if (held !== slotValue(before, slot) && !(last && last.ticket < ticket && last.value === held)) return false;
      filled.current.set(key, { ticket, value: slotValue(update(now), slot) });
      return true;
    };
  };

  const put = (accept: Claim, id: string, slot: Slot, update: (question: Question) => Question, message: EditorTextKey) => {
    if (!accept(slot, update)) return;
    breakHistoryGroup();
    change(id, update);
    offerUndo(tx(message), 'success');
  };
  /** Says why a file or link was refused; `false` tells whoever handed it over that it was not taken. */
  const fail = (message: string) => { notify.show({ id: 'media-intake', message, tone: 'error' }); return false; };

  /** The picture behind a link as a Data URL; a site that does not let it be copied is remembered, so the card can say so. */
  const copyOf = async (url: string) => {
    const data = await embedImage(url);
    if (!data && navigator.onLine) setKeptLinks((previous) => new Set(previous).add(url));
    return data;
  };

  const copyIntoQuestion = async (id: string, typed: string) => {
    if (!/^https?:\/\//i.test(typed) || keptLinks.has(typed)) return;
    const ticket = ++arrived.current;
    let url = typed;
    const link = readLink(typed);
    if (link.service === 'wikimedia') {
      // The page of a picture stands for the picture.
      const found = await resolveLink(typed, link);
      if (!alive.current || !found || typeof found !== 'object' || found.kind !== 'image' || find(id)?.imageUrl !== typed) return;
      url = found.url;
      breakHistoryGroup();
      change(id, (question) => question.imageUrl === typed ? { ...question, imageUrl: url } : question);
    }
    const data = await copyOf(url);
    // The copy replaces the link only while the question still shows it.
    if (!alive.current || !data || find(id)?.imageUrl !== url) return;
    // The same picture as the link, so a file chosen after the link was typed still takes its place.
    filled.current.set(`${id}:image`, { ticket, value: data });
    breakHistoryGroup();
    change(id, (question) => question.imageUrl === url ? { ...question, imageUrl: data } : question);
  };

  const addLink = async (accept: Claim, id: string, url: string): Promise<boolean | void> => {
    const image = (address: string) => put(accept, id, 'image', (question) => withImage(question, address), 'intakeImageAdded');
    const clip = (update: (question: Question) => Question) => put(accept, id, 'clip', update, 'intakeClipAdded');
    const link = readLink(url);
    if (link.service === 'youtube') return clip((question) => withYouTube(withNewClip(question, 'youtube'), url));
    if (/^data:image\//i.test(url)) return image(url);
    if (/^data:/i.test(url)) return clip((question) => ({ ...withNewClip(question, 'base64'), audioUrl: url }));
    const problem = linkProblem(link, tx);
    if (problem) return fail(problem);
    // Asking the server can take seconds, in which nothing else would show that the link arrived.
    notify.show({ id: 'media-intake', message: tx('intakeChecking') });
    const found = await resolveLink(url, link);
    const copy = found && typeof found === 'object' && found.kind === 'image' ? await copyOf(found.url) : null;
    if (!alive.current) return;
    notify.dismiss('media-intake');
    if (found === 'missing') return fail(tx('intakeMissing'));
    if (found === 'blocked') return fail(tx('intakeBlocked'));
    if (found === 'noAnswer') return fail(tx('intakeNoAnswer'));
    if (!found) return fail(tx(navigator.onLine ? 'intakeNotMedia' : 'intakeOffline'));
    if (found.kind === 'soundcloud') return clip((question) => ({ ...withNewClip(question, 'soundcloud'), audioUrl: found.url }));
    if (found.kind === 'clip') return clip((question) => ({ ...withNewClip(question, 'url'), audioUrl: found.url }));
    image(copy ?? found.url);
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

  /** The claim on the clip box for a recording that gets its id only once it is stored. */
  const uploadedClip = (accept: Claim) => (storedId: string) => accept('clip', (question) => ({ ...withClipSource(question, 'upload'), uploadedMediaId: storedId }));

  const addOne = async (id: string, item: Intake): Promise<boolean | void> => {
    const accept = claim(id);
    if (item.kind === 'link') return addLink(accept, id, item.url);
    if (item.kind === 'clipFile') {
      breakHistoryGroup();
      if (await uploadClip(id, item.file, { newClip: true, quiet: true, wanted: uploadedClip(accept) })) offerUndo(tx('intakeClipAdded'), 'success');
      return;
    }
    const refused = await placeImageFile(item.file, (data) => put(accept, id, 'image', (question) => withImage(question, data), 'intakeImageAdded'));
    if (refused) return fail(t(refused));
  };

  /** Resolves whether everything handed over was taken. */
  const addAll = async (id: string, result: IntakeResult): Promise<boolean> => {
    if (!result) return fail(tx('intakeWrongFile'));
    let taken = true;
    for (const item of result) if (await addOne(id, item) === false) taken = false;
    return taken;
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

  const add = (id: string, result: IntakeResult): Promise<boolean> => track(addAll(id, result));

  const embedLinkedImage = (id: string, url: string) => track(copyIntoQuestion(id, url));

  /** A picture chosen in the question's picture box, which shows the refusal itself. */
  const pickImage = (id: string, file: File) => {
    const accept = claim(id);
    return track(placeImageFile(file, (data) => {
      if (!accept('image', (question) => withImage(question, data))) return;
      breakHistoryGroup();
      change(id, (question) => withImage(question, data));
    }));
  };

  /**
   * A recording chosen in the question's clip box. In place of another file it starts without the old one's fragment, as a
   * dropped file does; the same file again, or one an imported quiz is still waiting for, keeps it.
   */
  const pickClip = (id: string, file: File) => {
    const held = find(id);
    const newClip = Boolean(held?.uploadedMediaId) && file.name !== held?.uploadedMediaName;
    return track(uploadClip(id, file, { newClip, wanted: uploadedClip(claim(id)) }));
  };

  /** Resolves once every file and link handed over so far is in its question, or has been refused. */
  const settled = async () => { await Promise.allSettled([...running.current]); };

  const busy = () => running.current.size > 0;

  /**
   * A wiki link put in while the wiki could not be asked (pasted offline) may not play. Its copy takes its place once the
   * wiki answers: when the connection comes back, or when the quiz is opened again. Not as the links change: the picture
   * field changes with every key.
   */
  const copied = useRef(new Set<string>());
  const takeCopy = async ({ id, key, url, file }: WikiLink) => {
    const found = await playableCopy(file);
    if (found === file) return;
    // A picture is copied into the quiz, as a pasted one is.
    const value = key === 'imageUrl' ? await copyOf(found) ?? found : found;
    if (!alive.current || find(id)?.[key] !== url) return;
    // Not a second time, once the author has undone it.
    copied.current.add(`${id} ${url}`);
    breakHistoryGroup();
    change(id, (question) => question[key] === url ? { ...question, [key]: value } : question);
    offerUndo(tx('intakeCopyTaken'), 'success');
  };
  useEffect(() => {
    if (paused) return undefined;
    const ask = () => {
      if (!navigator.onLine) return;
      for (const link of latestQuiz().questions.flatMap(wikiLinks)) if (!copied.current.has(`${link.id} ${link.url}`)) void track(takeCopy(link));
    };
    ask();
    window.addEventListener('online', ask);
    return () => window.removeEventListener('online', ask);
    // The quiz is read when asked, so the functions of the first render do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  return { add, track, settled, busy, pickImage, pickClip, embedLinkedImage, keptLinks };
}
