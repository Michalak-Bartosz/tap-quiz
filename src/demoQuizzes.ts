import { demoQuiz, demoQuizTwo, type Quiz } from './domain';
import type { Locale } from './i18n';

type Translation = { title: string; description: string; questions: { text: string; options: string[] }[] };

const PL: Record<'koala' | 'beaver', Translation> = {
  koala: {
    title: 'Quiz o koalach',
    description: 'Mały quiz o najsłynniejszym australijskim torbaczu.',
    questions: [
      { text: 'Gdzie koale żyją na wolności?', options: ['Australia', 'Madagaskar', 'Japonia', 'Islandia'] },
      { text: 'Czym głównie żywią się koale?', options: ['Liśćmi eukaliptusa', 'Pędami bambusa', 'Korą drzew', 'Kwiatami akacji'] },
      { text: 'Co pomaga koali trzymać się gałęzi?', options: ['Płetwiste stopy', 'Ostre pazury', 'Długi ogon', 'Rogi'] },
      { text: 'Jakim zwierzęciem jest koala?', options: ['Torbaczem', 'Gadem', 'Gryzoniem', 'Ptakiem'] },
      { text: 'Kiedy koale są najbardziej aktywne?', options: ['Głównie w nocy', 'Tylko w południe', 'Tylko o świcie', 'Tylko zimą'] },
    ],
  },
  beaver: {
    title: 'Quiz o bobrach',
    description: 'Poznaj niezwykłych inżynierów świata zwierząt.',
    questions: [
      { text: 'Z czego bobry budują tamy?', options: ['Gałęzi i błota', 'Piasku i muszli', 'Trawy i piór', 'Samych liści i kamieni'] },
      { text: 'Co pomaga bobrowi pływać?', options: ['Płaski ogon', 'Długie uszy', 'Błoniaste skrzydła', 'Zakręcony róg'] },
      { text: 'Jak nazywa się dom bobra?', options: ['Żeremie', 'Nora', 'Gniazdo', 'Legowisko'] },
      { text: 'Jakie drzewa bobry często ścinają na pokarm i budulec?', options: ['Osiki i wierzby', 'Palmy i oliwki', 'Tylko cedry i sosny', 'Kokosy i banany'] },
      { text: 'Po co bobry budują tamy?', options: ['By stworzyć bezpieczny staw', 'By magazynować jedzenie na drzewach', 'By przejść przez suchy ląd', 'By łapać owady w locie'] },
    ],
  },
};

function localize(quiz: Quiz, translation: Translation): Quiz {
  return {
    ...quiz,
    title: translation.title,
    description: translation.description,
    questions: quiz.questions.map((question, index) => ({
      ...question,
      text: translation.questions[index]?.text ?? question.text,
      options: translation.questions[index]?.options ?? question.options,
    })),
  };
}

export function localizedDemoQuizzes(locale: Locale): [Quiz, Quiz] {
  return locale === 'pl'
    ? [localize(demoQuiz, PL.koala), localize(demoQuizTwo, PL.beaver)]
    : [demoQuiz, demoQuizTwo];
}
