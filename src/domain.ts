// Public entry point of the domain model. The code lives in focused modules; import from here for convenience.
export * from './quiz/questionTypes';
export * from './game/scoring';
export * from './quiz/translations';
export { DEFAULT_DEMO_QUIZ, DEMO_QUIZZES, isDemoQuizId } from './demo/demoQuizzes';
export * from './quiz/quizSchema';
export * from './game/roomSchema';
export { QUIZ_COLOR_IDS, QUIZ_ICON_IDS } from './quiz/quizIconCatalog';
