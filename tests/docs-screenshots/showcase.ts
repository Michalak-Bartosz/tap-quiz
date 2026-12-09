import type { Locale } from '../../src/i18n';

/** A quiz with every question kind and a translation, seeded into localStorage for the documentation screenshots. */
export function showcaseQuiz(base: Locale) {
  const other: Locale = base === 'en' ? 'pl' : 'en';
  const text = {
    en: {
      title: 'Space quiz', description: 'Planets, moons and distances.',
      q1: 'Which planet is the largest in the Solar System?', o1: ['Mars', 'Jupiter', 'Venus', 'Mercury'],
      q2: 'The Sun is a star.', o2: ['True', 'False'],
      q3: 'Put the planets in order from the Sun.', o3: ['Mercury', 'Venus', 'Earth', 'Mars'],
      q4: 'How far is the Moon from Earth (thousand km)?',
      q5: 'What is the name of Earth’s natural satellite?', a5: ['Moon', 'The Moon'],
    },
    pl: {
      title: 'Quiz o kosmosie', description: 'Planety, księżyce i odległości.',
      q1: 'Która planeta jest największa w Układzie Słonecznym?', o1: ['Mars', 'Jowisz', 'Wenus', 'Merkury'],
      q2: 'Słońce jest gwiazdą.', o2: ['Prawda', 'Fałsz'],
      q3: 'Ułóż planety w kolejności od Słońca.', o3: ['Merkury', 'Wenus', 'Ziemia', 'Mars'],
      q4: 'Jak daleko jest Księżyc od Ziemi (tysiące km)?',
      q5: 'Jak nazywa się naturalny satelita Ziemi?', a5: ['Księżyc', 'Ksiezyc'],
    },
  };
  const b = text[base];
  const o = text[other];
  return {
    title: b.title, description: b.description, language: base, icon: 'rocket', color: 'indigo',
    questions: [
      { id: 'q1', text: b.q1, options: b.o1, correctOptionIndex: 1, timeLimit: 60 },
      { id: 'q2', kind: 'TRUE_FALSE', text: b.q2, options: b.o2, correctOptionIndex: 0, timeLimit: 60 },
      { id: 'q3', kind: 'ORDERING', text: b.q3, options: b.o3, correctOptionIndex: 0, timeLimit: 60 },
      { id: 'q4', kind: 'SLIDER', text: b.q4, options: [], correctOptionIndex: 0, timeLimit: 60, slider: { min: 0, max: 600, step: 10, correct: 380, tolerance: 20 } },
      { id: 'q5', kind: 'TEXT', text: b.q5, options: [], correctOptionIndex: 0, timeLimit: 60, acceptedAnswers: b.a5 },
    ],
    translations: {
      [other]: {
        title: o.title, description: o.description,
        questions: {
          q1: { text: o.q1, options: o.o1 }, q2: { text: o.q2, options: o.o2 }, q3: { text: o.q3, options: o.o3 },
          q4: { text: o.q4, options: [] }, q5: { text: o.q5, options: [], acceptedAnswers: o.a5 },
        },
      },
    },
  };
}
