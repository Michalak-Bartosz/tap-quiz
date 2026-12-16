import { useState } from 'react';
import { DEFAULT_DEMO_QUIZ, type Quiz, type QuizIssue } from '../../domain';
import { quizColorFor, quizIconFor } from '../quizVisuals';

/** Editor and Practice session state: the quiz being edited, its validation, and what the editor opens with. */
export function useEditorState() {
  const [editingQuiz, setEditingQuiz] = useState<Quiz>(DEFAULT_DEMO_QUIZ);
  const [practiceQuiz, setPracticeQuiz] = useState<Quiz | null>(null);
  /** Opens the editor with the AI helper already showing (on this tab); the editor takes it once. */
  const [editorAi, setEditorAi] = useState<'build' | 'paste' | null>(null);
  const [editorError, setEditorError] = useState('');
  const [editorIssues, setEditorIssues] = useState<QuizIssue[]>([]);
  const [editorBaseline, setEditorBaseline] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  return {
    editingQuiz, setEditingQuiz, practiceQuiz, setPracticeQuiz, editorAi, setEditorAi,
    editorError, setEditorError, editorIssues, setEditorIssues, editorBaseline, setEditorBaseline,
    confirmDiscard, setConfirmDiscard,
    editingQuizIcon: quizIconFor(editingQuiz),
    editingQuizColor: quizColorFor(editingQuiz),
  };
}
