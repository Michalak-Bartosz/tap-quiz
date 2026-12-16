import { useEffect, useMemo, useState } from 'react';
import { localizedDemoQuizzes } from '../../demo/demoQuizzes';
import type { Locale } from '../../i18n';
import { DEFAULT_DEMO_QUIZ, isDemoQuizId, type Quiz } from '../../domain';
import { subscribeLibraryChanges, takeInitialLibrary } from '../libraryStore';
import { readSelectedQuizId, rememberSelectedQuizId } from '../storage';

/** The quiz library as the UI sees it: saved quizzes, the built-in demos and the selected quiz. */
export function useLibraryState(locale: Locale) {
  const [customQuizzes, setCustomQuizzes] = useState<Quiz[]>(takeInitialLibrary);
  const [selectedQuizId, setSelectedQuizId] = useState(() => {
    const remembered = readSelectedQuizId();
    return remembered && (isDemoQuizId(remembered) || customQuizzes.some((quiz) => quiz.id === remembered)) ? remembered : DEFAULT_DEMO_QUIZ.id;
  });
  useEffect(() => rememberSelectedQuizId(selectedQuizId), [selectedQuizId]);
  // Another tab saved or deleted quizzes: follow it, otherwise the next save here would overwrite those changes.
  useEffect(() => subscribeLibraryChanges(setCustomQuizzes), []);

  const allQuizzes = useMemo(() => {
    const customById = new Map(customQuizzes.map((quiz) => [quiz.id, quiz]));
    const demos = localizedDemoQuizzes(locale);
    const builtInIds = new Set(demos.map((quiz) => quiz.id));
    return [
      ...demos.map((demo) => customById.get(demo.id) ?? demo),
      ...customQuizzes.filter((quiz) => !builtInIds.has(quiz.id)),
    ];
  }, [customQuizzes, locale]);
  const selectedQuiz = allQuizzes.find((quiz) => quiz.id === selectedQuizId) ?? DEFAULT_DEMO_QUIZ;

  return { customQuizzes, setCustomQuizzes, selectedQuizId, setSelectedQuizId, allQuizzes, selectedQuiz };
}
