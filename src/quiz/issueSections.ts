import type { QuizIssueCode } from './quizSchema';

/** The part of the question editor that owns a problem: it is shown there and nowhere else. */
export type IssueSection = 'prompt' | 'media' | 'answers' | 'delivery' | 'settings';

export const ISSUE_SECTION: Partial<Record<QuizIssueCode, IssueSection>> = {
  questionText: 'prompt', other: 'prompt',
  imageUrl: 'media', audioUrl: 'media', audioBase64: 'media', audioStart: 'media', audioEnd: 'media', audioBoth: 'media', youtube: 'media',
  answerCount: 'answers', answerText: 'answers', correctAnswer: 'answers', slider: 'answers', sliderCorrect: 'answers',
  sliderTolerance: 'answers', sliderCloseRange: 'answers', acceptedAnswers: 'answers', trueFalseCount: 'answers', orderingCount: 'answers',
  noOptions: 'answers', correctIndexZero: 'answers', strayField: 'answers',
  oralNeedsBuzzer: 'delivery', buzzerKind: 'delivery', buzzerSettings: 'delivery', singleSettings: 'delivery',
  bidNeedsBuzzer: 'delivery', bidNeedsClip: 'delivery', dropTileKind: 'delivery',
  partsKind: 'answers', answerParts: 'answers',
  timeLimit: 'settings', pointsWeight: 'settings', pointsWeightType: 'settings',
};

export function issueCodesOf(section: IssueSection): QuizIssueCode[] {
  return (Object.keys(ISSUE_SECTION) as QuizIssueCode[]).filter((code) => ISSUE_SECTION[code] === section);
}

/** Question fields whose edit may reveal a problem in each section. */
export const SECTION_FIELDS: Readonly<Record<IssueSection, readonly string[]>> = {
  prompt: ['text'],
  media: ['imageUrl', 'imageAlt', 'imageFocus', 'imageZoom', 'imageRevealZoomOut', 'autoCinema', 'audioSourceType', 'audioUrl', 'youtubeVideoId', 'youtubeMode', 'answerFromClipStart', 'uploadedMediaId', 'audioStartSec', 'audioEndSec', 'audioDurationSec'],
  answers: ['options', 'correctOptionIndex', 'correctOptionIndexes', 'kind', 'slider', 'acceptedAnswers', 'parts'],
  delivery: ['delivery', 'buzzer', 'single'],
  settings: ['timeLimit', 'pointsWeight'],
};
