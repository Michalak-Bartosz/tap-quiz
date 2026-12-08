import { demoQuiz, demoQuizTwo, type Quiz } from './domain';
import type { Locale } from './i18n';

type Translation = { title: string; description: string; questions: { text: string; options: string[]; accepted?: string[] }[] };

const PL: Record<'koala' | 'beaver', Translation> = {
  koala: {
    title: 'Quiz o koalach',
    description: 'Mały quiz o najsłynniejszym australijskim torbaczu.',
    questions: [
      { text: 'Czym głównie żywią się koale?', options: ['Liśćmi eukaliptusa', 'Pędami bambusa', 'Korą drzew', 'Kwiatami akacji'] },
      { text: 'Koala jest torbaczem.', options: ['Prawda', 'Fałsz'] },
      { text: 'Ułóż wczesne życie koali w kolejności.', options: ['Malutki młody wspina się do torby', 'Przez około sześć miesięcy rośnie w torbie', 'Jeździ na plecach matki', 'Młody koala żyje samodzielnie'] },
      { text: 'Jakie zwierzę jest na obrazku?', options: ['Koala', 'Panda', 'Leniwiec', 'Wombat'] },
      { text: 'Ile sygnałów dźwiękowych słyszysz?', options: ['3', '2', '4', '5'] },
      { text: 'Jaki kolor ma ekran na końcu nagrania?', options: ['Czerwony', 'Niebieski', 'Żółty', 'Zielony'] },
      { text: 'Ile godzin na dobę śpi koala?', options: [] },
      { text: 'Liśćmi którego drzewa żywią się koale?', options: [], accepted: ['Eukaliptus', 'Eukaliptusa', 'Drzewo eukaliptusowe'] },
      { text: 'Kto jest głównym bohaterem tego krótkiego filmu?', options: ['Królik', 'Koala', 'Bóbr'] },
      { text: 'Spójrz na obrazek i policz sygnały: czy ich liczba jest nieparzysta czy parzysta?', options: ['Nieparzysta', 'Parzysta'] },
      { text: 'Jak długi jest nowo narodzony młody koala, w centymetrach?', options: [] },
    ],
  },
  beaver: {
    title: 'Quiz o bobrach',
    description: 'Poznaj niezwykłych inżynierów świata zwierząt.',
    questions: [
      { text: 'Z czego bobry budują tamy?', options: ['Gałęzi i błota', 'Piasku i muszli', 'Trawy i piór', 'Samych liści i kamieni'] },
      { text: 'Przednie zęby bobra rosną przez całe życie.', options: ['Prawda', 'Fałsz'] },
      { text: 'Ułóż etapy budowy tamy w kolejności.', options: ['Przegryzanie drzew', 'Przeciąganie gałęzi do strumienia', 'Uszczelnianie gałęzi błotem', 'Za tamą powstaje staw'] },
      { text: 'Jakie zwierzę jest na obrazku?', options: ['Bóbr', 'Wydra', 'Chomik', 'Wiewiórka'] },
      { text: 'Ile sygnałów dźwiękowych słyszysz?', options: ['4', '3', '2', '5'] },
      { text: 'Jaki kolor ma ekran na końcu nagrania?', options: ['Zielony', 'Czerwony', 'Niebieski', 'Żółty'] },
      { text: 'Przez ile minut bóbr może przebywać pod wodą?', options: [] },
      { text: 'Jak nazywa się dom bobra?', options: [], accepted: ['Żeremie'] },
      { text: 'Jak nazywa się ten krótki film Blender Foundation?', options: ['Big Buck Bunny', 'Sintel', 'Łzy ze stali'] },
      { text: 'Spójrz na obrazek i policz sygnały: czy ich liczba jest parzysta czy nieparzysta?', options: ['Parzysta', 'Nieparzysta'] },
      { text: 'Jak długi jest płaski ogon bobra, w centymetrach (mniej więcej)?', options: [] },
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
      ...(translation.questions[index]?.accepted ? { acceptedAnswers: translation.questions[index].accepted } : {}),
    })),
  };
}

export function localizedDemoQuizzes(locale: Locale): [Quiz, Quiz] {
  return locale === 'pl'
    ? [localize(demoQuiz, PL.koala), localize(demoQuizTwo, PL.beaver)]
    : [demoQuiz, demoQuizTwo];
}
