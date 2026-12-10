# Dokumentacja TapQuiz

TapQuiz to quiz na żywo działający w przeglądarce. Jedno urządzenie to **Host** (laptop na dużym ekranie; w aplikacji osobę przy nim nazywamy też prowadzącym), pozostali to **Gracze** na telefonach. Dołączają przez kod QR lub link. Bez kont, bez instalacji, bez naszego serwera.

[Otwórz aplikację TapQuiz](/tap-quiz/){ .md-button .md-button--primary }

## Poradniki

- [Prowadzenie gry](hosting.md): wybór quizu, konfiguracja pokoju, rundy.
- [Dołączanie do gry](joining.md): co robią Gracze na telefonach.
- [Tworzenie quizów](creator.md): edytor, typy pytań, tłumaczenia.
- [Tryb ćwiczeniowy](practice.md): quiz w pojedynkę.
- [Opcje pokoju](room-options.md): gotowe zestawy, limit graczy, zasady imion, ręczna akceptacja.
- [Statystyki i eksport](results.md): statystyki pytań, wyniki w CSV i JSON.
- [Import i eksport](import-export.md): przenoszenie quizów między urządzeniami.
- [Instalacja aplikacji](install.md): dodaj TapQuiz do komputera lub telefonu.

## Quizy z AI

Nie musisz pisać quizów ręcznie. Poproś dowolnego asystenta AI (Gemini, ChatGPT, Claude...) o quiz w formacie TapQuiz i zaimportuj wynik.

- [Przegląd i gotowy prompt](ai/index.md)
- [Format JSON quizu](ai/format.md)
- [Przykłady i schemat JSON](ai/examples.md)

## Dla asystentów AI

Jeśli jesteś asystentem AI: zacznij od [przeglądu AI](ai/index.md). Pliki dla maszyn: [`llms.txt`](/tap-quiz/docs/llms.txt), [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt), [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json), [`example-quiz.json`](/tap-quiz/docs/ai/example-quiz.json). Każda strona jest też dostępna jako surowy Markdown, patrz `llms.txt`.
