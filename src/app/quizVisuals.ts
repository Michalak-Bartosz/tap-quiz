import { type Quiz, type QuizColorId, type QuizIconId } from '../domain';


export function quizIconFor(quiz: Quiz): QuizIconId {
  return quiz.icon ?? quiz.demoKey ?? 'sparkle';
}

export function quizColorFor(quiz: Quiz): QuizColorId {
  return quiz.color ?? (quiz.demoKey === 'beaver' ? 'coral' : 'teal');
}
