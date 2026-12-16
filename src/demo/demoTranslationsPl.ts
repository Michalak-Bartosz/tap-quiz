import type { QuizTranslation } from '../quiz/translations';

/** Polish translations of the demo quizzes, keyed by question id. */
export const demoKoalaPl: QuizTranslation = {
  title: 'Quiz o koalach',
  description: 'Mały quiz o najsłynniejszym australijskim torbaczu.',
  questions: {
    'koala-q1': { text: 'Czym głównie żywią się koale?', options: ['Liśćmi eukaliptusa', 'Pędami bambusa', 'Korą drzew', 'Kwiatami akacji'] },
    'koala-q2': { text: 'Koala jest torbaczem.', options: ['Prawda', 'Fałsz'] },
    'koala-q3': { text: 'Ułóż wczesne życie koali w kolejności.', options: ['Malutki młody wspina się do torby', 'Przez około sześć miesięcy rośnie w torbie', 'Jeździ na plecach matki', 'Młody koala żyje samodzielnie'] },
    'koala-q4': { text: 'Jakie zwierzę jest na obrazku?', options: ['Koala', 'Panda', 'Leniwiec', 'Wombat'] },
    'koala-q5': { text: 'Ile sygnałów dźwiękowych słyszysz?', options: ['3', '2', '4', '5'] },
    'koala-q6': { text: 'Jaki kolor ma ekran na końcu nagrania?', options: ['Czerwony', 'Niebieski', 'Żółty', 'Zielony'] },
    'koala-q7': { text: 'Ile godzin na dobę śpi koala?', options: [] },
    'koala-q8': { text: 'Liśćmi którego drzewa żywią się koale?', options: [], acceptedAnswers: ['Eukaliptus', 'Eukaliptusa', 'Drzewo eukaliptusowe'] },
    'koala-q9': { text: 'Kto jest głównym bohaterem tego krótkiego filmu?', options: ['Królik', 'Koala', 'Bóbr'] },
    'koala-q10': { text: 'Spójrz na obrazek i policz sygnały: czy ich liczba jest nieparzysta czy parzysta?', options: ['Nieparzysta', 'Parzysta'] },
    'koala-q11': { text: 'Jak długi jest nowo narodzony młody koala, w centymetrach?', options: [] },
  },
};

export const demoBeaverPl: QuizTranslation = {
  title: 'Quiz o bobrach',
  description: 'Poznaj niezwykłych inżynierów świata zwierząt.',
  questions: {
    'beaver-q1': { text: 'Z czego bobry budują tamy?', options: ['Gałęzi i błota', 'Piasku i muszli', 'Trawy i piór', 'Samych liści i kamieni'] },
    'beaver-q2': { text: 'Przednie zęby bobra rosną przez całe życie.', options: ['Prawda', 'Fałsz'] },
    'beaver-q3': { text: 'Ułóż etapy budowy tamy w kolejności.', options: ['Przegryzanie drzew', 'Przeciąganie gałęzi do strumienia', 'Uszczelnianie gałęzi błotem', 'Za tamą powstaje staw'] },
    'beaver-q4': { text: 'Jakie zwierzę jest na obrazku?', options: ['Bóbr', 'Wydra', 'Chomik', 'Wiewiórka'] },
    'beaver-q5': { text: 'Ile sygnałów dźwiękowych słyszysz?', options: ['4', '3', '2', '5'] },
    'beaver-q6': { text: 'Jaki kolor ma ekran na końcu nagrania?', options: ['Zielony', 'Czerwony', 'Niebieski', 'Żółty'] },
    'beaver-q7': { text: 'Przez ile minut bóbr może przebywać pod wodą?', options: [] },
    'beaver-q8': { text: 'Jak nazywa się dom bobra?', options: [], acceptedAnswers: ['Żeremie'] },
    'beaver-q9': { text: 'Jak nazywa się ten krótki film Blender Foundation?', options: ['Big Buck Bunny', 'Sintel', 'Łzy ze stali'] },
    'beaver-q10': { text: 'Spójrz na obrazek i policz sygnały: czy ich liczba jest parzysta czy nieparzysta?', options: ['Parzysta', 'Nieparzysta'] },
    'beaver-q11': { text: 'Jak długi jest płaski ogon bobra, w centymetrach (mniej więcej)?', options: [] },
  },
};
