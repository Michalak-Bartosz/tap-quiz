import { type Quiz, type QuizColorId, type QuizIconId } from '../domain';

export function quizIconFor(quiz: Quiz): QuizIconId {
  return quiz.icon ?? 'sparkle';
}

export function quizColorFor(quiz: Quiz): QuizColorId {
  return quiz.color ?? 'teal';
}
