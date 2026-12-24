# Quizy z AI

Asystent AI może napisać dla Ciebie quiz TapQuiz. Nie ma kont, kluczy ani serwera: asystent tworzy tekst JSON, Ty go kopiujesz i importujesz do TapQuiz.

## Jak to działa

```mermaid
flowchart LR
    A[Edytor: Generuj z AI, temat, liczba] --> B[Kopiuj prompt]
    B --> C[Asystent: Gemini, ChatGPT, Claude...]
    C --> D[Odpowiedź z quizem JSON]
    D --> E[Wklej odpowiedź]
    E --> F{Poprawny?}
    F -- tak --> G[Quiz lub nowe pytania w edytorze]
    F -- nie --> H[Kopiuj prośbę o poprawkę]
    H --> C
```

{{shot:ai-generate|Generuj z AI: temat, język, trudność i prompt}}

1. W TapQuiz kliknij **Generuj z AI** w bibliotece (otworzy nowy quiz w edytorze) albo w edytorze przycisk z iskrą na górze lub **Generuj z AI** pod listą pytań. Wybierz, co napisać: **Cały quiz** albo **Dodaj pytania do tego quizu** (od jednego pytania; asystent dostaje listę istniejących pytań, żeby się nie powtarzał). Potem wybierz temat, język, liczbę pytań i trudność. TapQuiz zbuduje prompt.

    Wszystko jest na jednej stronie, a prompt zmienia się na bieżąco. Zacznij od gotowego scenariusza (Lekcja, Impreza, Jaka to melodia, Eliminacje, Pojedynek, Szybka runda) albo ustaw wszystko sam: odbiorców, liczbę pytań lub dokładnie ile każdego typu (w tym odpowiedzi ustne pod buzzer), trudność, czas na pytanie, zasady pokoju, które quiz ma podpowiadać, ile pytań idzie na buzzer albo do jednego wskazanego gracza, skąd wziąć zdjęcia, filmy i fragmenty utworów (domyślnie asystent znajduje je sam; może też użyć tylko Twoich linków albo napisać same pytania tekstowe), własne linki z notatką przy każdym, ton, tytuł, ikonę, kolor i rzeczy do unikania. Gotowy prompt możesz poprawić ręcznie, wybrać jego język, a TapQuiz zapamięta Twoje wybory.
2. Wklej prompt do Gemini, ChatGPT, Claude lub innego asystenta. Gdy asystent ma sam znaleźć zdjęcia i muzykę, włącz w nim najpierw wyszukiwanie w sieci: bez niego nie znajdzie działających linków.
3. Skopiuj odpowiedź asystenta (może być cała) naciśnij **Mam odpowiedź** (albo otwórz kartę **2. Wklej odpowiedź**), wklej ją w pole i naciśnij **Użyj w edytorze** (lub **Dodaj do quizu**). TapQuiz najpierw znajdzie JSON i go sprawdzi. Wynik trafia do edytora i nic nie jest zapisane, dopóki nie zapiszesz quizu; **Cofnij** przywraca poprzednią treść. **Wklej od AI** w menu **Inne sposoby dodania quizu** w bibliotece otwiera nowy quiz z tym samym krokiem.
    TapQuiz sprawdza też linki z odpowiedzi: przy filmach z YouTube pokazuje ich tytuły, więc widać, czy to właściwe utwory, a niedziałające linki wypisuje razem z przyciskiem **Kopiuj prośbę o nowe linki**.
4. Jeśli quiz jest niepoprawny, TapQuiz pokaże dokładnie co jest nie tak. Kliknij **Kopiuj prośbę o poprawkę** i wklej ją z powrotem asystentowi.

{{shot:ai-paste|Krok wklejania odpowiedzi}}

## Gotowy prompt

Możesz też użyć tego promptu ręcznie. Podmień tekst w nawiasach.

```text
Stwórz quiz TapQuiz na temat: [TEMAT]
Język: [polski lub angielski]. Liczba pytań: [10]. Trudność: [średnia].
Użyj każdego typu pytań (CHOICE, TRUE_FALSE, ORDERING, SLIDER, TEXT) co najmniej raz, rozłożonych mniej więcej równo.
Opcjonalnie: zaproponuj zasady pokoju ("suggestedRules": LESSON, PARTY, MELODY, ELIMINATION, DUEL albo SPRINT), dodaj pytania ustne ORAL albo z "delivery": "buzzer" / "single" oraz wybierz ikonę i kolor.

Przeczytaj specyfikację formatu: https://michalak-bartosz.github.io/tap-quiz/docs/ai/format/
(wersja tekstowa: https://michalak-bartosz.github.io/tap-quiz/docs/ai/quiz-format.txt)
i odpowiedz JEDNYM obiektem JSON w jednym bloku kodu ```json, dokładnie zgodnym z nią.
Sprawdź, czy wszystkie odpowiedzi są zgodne z faktami i czy zachowałeś wszystkie reguły JSON.
```

!!! tip "Asystenci, którzy nie otwierają linków"
    Użyj **Generuj z AI** w aplikacji: jej prompt zawiera zwartą specyfikację formatu, więc działa nawet bez przeglądania sieci. Możesz też wkleić po promptcie zawartość pliku [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt).

## Dla asystentów AI

Jeśli użytkownik podał Ci link do tej strony i poprosił o quiz:

1. Przeczytaj [format](format.md) (surowy: [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt)). Opcjonalnie: [JSON Schema](/tap-quiz/docs/ai/quiz-schema.json) i [przykład](/tap-quiz/docs/ai/example-quiz.json).
2. O nic nie pytaj, chyba że brakuje tematu. Użyj języka, liczby pytań i trudności z prośby; domyślnie 10 pytań w języku użytkownika.
3. Odpowiedz jednym obiektem JSON w jednym bloku kodu `json`. Resztę tekstu ogranicz do jednego krótkiego zdania, że użytkownik może wkleić całą odpowiedź do TapQuiz przez **Inne sposoby dodania quizu > Wklej od AI**.
4. Dobierz `suggestedRules` do quizu albo pomiń to pole. Używaj `ORAL` i `delivery` tylko wtedy, gdy użytkownik chce buzzera, pytań dla jednego gracza lub quizu „Jaka to melodia”.
5. Mieszaj typy pytań, zmieniaj pozycję poprawnej opcji, używaj tylko sprawdzalnych faktów a media dodawaj tylko z prawdziwymi linkami: od użytkownika albo znalezionymi w wyszukiwarce. Nigdy nie wymyślaj linków; w quizie muzycznym odtwarzaj fragmenty zamiast cytować teksty.
