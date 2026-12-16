import { useEffect, useMemo, useState } from 'react';
import { localizedDemoQuizzes } from '../../demo/demoQuizzes';
import type { Locale } from '../../i18n';
import { demoQuiz, type Quiz } from '../../domain';
import { subscribeLibraryChanges, takeInitialLibrary } from '../libraryStore';
import { readSelectedQuizId, rememberSelectedQuizId } from '../storage';

/** The quiz library as the UI sees it: saved quizzes, the two built-in demos and the selected quiz. */
export function useLibraryState(locale: Locale) {
  const [customQuizzes, setCustomQuizzes] = useState<Quiz[]>(takeInitialLibrary);
  const [selectedQuizId, setSelectedQuizId] = useState(() => {
    const remembered = readSelectedQuizId();
    return remembered && (remembered.startsWith('demo-') || customQuizzes.some((quiz) => quiz.id === remembered)) ? remembered : demoQuiz.id;
  });
  useEffect(() => rememberSelectedQuizId(selectedQuizId), [selectedQuizId]);
  // Another tab saved or deleted quizzes: follow it, otherwise the next save here would overwrite those changes.
  useEffect(() => subscribeLibraryChanges(setCustomQuizzes), []);

  const allQuizzes = useMemo(() => {
    const customById = new Map(customQuizzes.map((quiz) => [quiz.id, quiz]));
    const [koala, beaver] = localizedDemoQuizzes(locale);
    const builtInIds = new Set([koala.id, beaver.id]);
    return [
      customById.get(koala.id) ?? koala,
      customById.get(beaver.id) ?? beaver,
      ...customQuizzes.filter((quiz) => !builtInIds.has(quiz.id)),
    ];
  }, [customQuizzes, locale]);
  const selectedQuiz = allQuizzes.find((quiz) => quiz.id === selectedQuizId) ?? demoQuiz;

  return { customQuizzes, setCustomQuizzes, selectedQuizId, setSelectedQuizId, allQuizzes, selectedQuiz };
}
