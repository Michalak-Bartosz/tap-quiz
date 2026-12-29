# Format JSON quizu

Quiz to jeden obiekt JSON (przy imporcie pliku można też podać tablicę takich obiektów). Zwarta wersja tekstowa: [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt); wersja dla maszyn: [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json). Nazwy pól i wartości (`CHOICE`, `correctOptionIndex`...) zawsze są po angielsku, a treści quizu mogą być w dowolnym z języków `en` i `pl`.

## Quiz

| Pole | Typ | Uwagi |
| --- | --- | --- |
| `title` | tekst | Wymagane, 1-70 znaków. |
| `description` | tekst | Opcjonalne, do 180 znaków. |
| `language` | `"en"` lub `"pl"` | Język tytułu, pytań i odpowiedzi. |
| `suggestedRules` | tekst | Opcjonalne: `LESSON PARTY MELODY ELIMINATION DUEL SPRINT`. Zasady pokoju, które quiz podpowiada przy konfiguracji; prowadzący może je zmienić. |
| `icon` | tekst | Opcjonalne, jedna z ikon poniżej. |
| `color` | tekst | Opcjonalne: `teal green sky blue indigo violet plum rose crimson coral amber slate`. |
| `translations` | obiekt | Opcjonalne, patrz [Tłumaczenia](#tumaczenia). |
| `questions` | tablica | Wymagane, co najmniej jedno pytanie. |

Ikony: `sparkle trophy star bolt heart flag target bulb crown rocket gift question book globe atom flask calculator pencil cap chat code music film gamepad palette camera mic dice koala beaver leaf paw fish flower tree sun moon mountain drop fire ball bike coffee pizza pin compass landmark clock shield key`.

## Pytanie

| Pole | Typ | Uwagi |
| --- | --- | --- |
| `id` | tekst | Wymagane, unikalne w quizie, np. `q1`. |
| `kind` | tekst | `CHOICE` (domyślnie), `MULTI`, `TRUE_FALSE`, `ORDERING`, `SLIDER`, `TEXT`, `ORAL`. |
| `text` | tekst | Wymagane, 3-300 znaków. |
| `options` | tablica tekstów | Odpowiedzi po 1-150 znaków; zasady zależą od `kind`. |
| `correctOptionIndex` | liczba całkowita | Indeks poprawnej opcji liczony od zera. Dla `MULTI`, `ORDERING`, `SLIDER`, `TEXT`, `ORAL` musi być `0`. |
| `correctOptionIndexes` | tablica liczb | Tylko `MULTI`: indeksy (od zera) wszystkich poprawnych opcji, co najmniej 2. |
| `timeLimit` | liczba całkowita | Sekundy, 5-120. Domyślnie 20. |
| `pointsWeight` | liczba | Większa od 0. Domyślnie 1. 0.5 dla łatwych, 2-3 dla trudnych pytań. |

### Typy

- **`CHOICE`**: 2-4 `options`; poprawna jest `options[correctOptionIndex]`. Zmieniaj pozycję poprawnej odpowiedzi.
- **`MULTI`**: 2-4 `options`, co najmniej dwie poprawne wypisane w `correctOptionIndexes`; `correctOptionIndex` to `0`. Gracze zaznaczają wszystkie: trafienie części bez błędu daje część punktów, jedna błędna zeruje.
- **`TRUE_FALSE`**: dokładnie 2 `options`, np. `["Prawda", "Fałsz"]`; `correctOptionIndex` to `0` lub `1`.
- **`ORDERING`**: 2-4 `options` zapisane w **poprawnej kolejności**. Gracze widzą je pomieszane. `correctOptionIndex` to `0`.
- **`SLIDER`**: `options` to `[]`, `correctOptionIndex` to `0`, wymagany obiekt `slider`: `{ "min": 0, "max": 100, "step": 5, "correct": 70, "tolerance": 5 }`. `correct` musi leżeć na siatce `min + k * step`, kroków może być najwyżej 1000, `tolerance` to 0 lub więcej (0 oznacza dokładną wartość). Opcjonalne `closeRange` (większe niż `tolerance`, najwyżej `max - min`) włącza punkty za bliskość: nietrafiona odpowiedź też daje punkty, które maleją równomiernie do zera w tej odległości od `correct`.
- **`TEXT`**: `options` to `[]`, `correctOptionIndex` to `0`, a `acceptedAnswers` zawiera 1-10 akceptowanych tekstów (do 60 znaków). Porównanie ignoruje wielkość liter, akcenty i interpunkcję, więc wypisz synonimy i inne nazwy, nie warianty pisowni.
- **`ORAL`**: odpowiedź ustna, np. „Jaka to melodia”. `options` to `[]`, `correctOptionIndex` to `0`, `delivery` musi być `"buzzer"` (pierwszy gracz, który naciśnie buzzer, odpowiada głosem, a prowadzący ocenia). Opcjonalne `parts` (do 6) to to, co ocenia prowadzący: `{ "id": "p1", "label": "Artysta", "value": "Queen" }`. Opcjonalne `buzzer`: `{ "answerSec": 15, "afterWrong": "restart", "wrongPenalty": 0.25 }`. `CHOICE`, `MULTI`, `TRUE_FALSE` i `TEXT` też mogą mieć `"delivery": "buzzer"`: gracz, który się zgłosi, odpowiada na telefonie, a aplikacja sama ocenia (`buzzer.bid: true` włącza licytację przed nagraniem z `audioEndSec` lub `audioDurationSec`: gracze licytują, ile sekund potrzebują, wygrywa najniższa oferta, słyszy tylko tyle i dostaje do x2,5 punktów; `buzzer.dropWrongTile: true` usuwa błędny kafelek `CHOICE` pozostałym). `ORDERING` i `SLIDER` nie mogą używać buzzera. `"delivery": "single"` (każdy rodzaj poza `ORAL`) pozwala odpowiadać jednemu wskazanemu graczowi, reszta patrzy; opcjonalnie `"single": { "pick": "rotate" | "random" | "host" }`, domyślnie po kolei.

### Opcjonalne media

Media działają przy każdym typie pytania. Używaj tylko linków, które naprawdę istnieją: podanych przez użytkownika albo znalezionych w sieci i skopiowanych dokładnie. Nigdy nie wymyślaj linku ani id filmu. Na ekranie AI prompt prosi asystenta, żeby sam znalazł media (w sekcji „Obrazy, filmy i muzyka” można to ograniczyć do własnych linków albo samego tekstu), a własne linki dodaje się w polu „Linki do dołączenia”.

| Pole | Uwagi |
| --- | --- |
| `imageUrl` | Link HTTPS do obrazu pokazywanego z pytaniem. |
| `imageAlt` | Opcjonalny krótki opis obrazu dla czytników ekranu (do 200 znaków). Napisz, co widać, a nie odpowiedź. |
| `imageFocus` | Opcjonalnie `{ "x": 0.5, "y": 0.5 }`: gdzie na obrazie jest temat (0 do 1 od lewego górnego rogu). Tam celuje powiększenie klawiszami i małe przycięte miniatury. |
| `imageZoom` | Opcjonalna liczba od 1 do 6 (edytor oferuje 1,5 do 6 co 0,5): obraz otwiera się przybliżony w punkcie `imageFocus` (na środku, gdy go brak). Pominięte pokazuje cały obraz. |
| `imageRevealZoomOut` | Opcjonalne. Po odpowiedzi przybliżony obraz oddala się do całości; `false` zostawia go przybliżonego. |
| `autoCinema` | Opcjonalne. Czy obraz lub film sam otwiera się w trybie kinowym (cały ekran Hosta, klip na czas odtwarzania, sam obraz od startu). Bez pola domyślnie tak tylko dla filmów: pliku wideo albo YouTube, o ile `youtubeMode` to nie `"audio"`. |
| `audioSourceType` | `"url"` (z `audioUrl`, bezpośredni plik audio lub wideo) `"youtube"` (z `youtubeVideoId`, 11-znakowy identyfikator lub link YouTube) albo `"soundcloud"` (z `audioUrl`, link do jednego utworu; sam dźwięk). Uzupełniane automatycznie, gdy brak. |
| `youtubeMode` | Tylko dla `"youtube"`: `"both"` (obraz i dźwięk, domyślnie), `"audio"` (tylko dźwięk, obraz zasłonięty) albo `"video"` (tylko obraz, wyciszony). Linki z music.youtube.com też działają. |
| `answerFromClipStart` | Opcjonalne `true` dla pytań w stylu „Jaka to melodia”: czas na odpowiedź płynie od startu klipu, gracze mogą odpowiadać w trakcie odtwarzania, a im szybsza odpowiedź, tym więcej punktów. Limit czasu dolicza się do długości klipu. Bez pola działa klasycznie (czas startuje po klipie). |
| `audioStartSec` | Początek odtwarzania, 0 lub więcej. |
| `audioEndSec` lub `audioDurationSec` | Opcjonalny koniec fragmentu (po początku) albo jego długość. Użyj jednego z nich, nigdy obu. |

Plików wgranych i Base64 asystent nie dostarczy; TapQuiz pomija je przy imporcie.

```json
{ "id": "q9", "kind": "CHOICE", "text": "Z jakiego filmu pochodzi ten fragment?",
  "options": ["Sintel", "Big Buck Bunny"], "correctOptionIndex": 1,
  "audioSourceType": "youtube", "youtubeVideoId": "aqz-KE-bpKQ", "audioStartSec": 60, "audioDurationSec": 6 }
```

## Tłumaczenia

`translations` przypisuje innemu językowi (`en` lub `pl`, nigdy językowi bazowemu `language`) przetłumaczoną treść:

```json
"translations": {
  "en": {
    "title": "Title",
    "description": "Description",
    "questions": {
      "q1": { "text": "Question?", "options": ["A", "B", "C", "D"] },
      "q5": { "text": "Text question?", "options": [], "acceptedAnswers": ["answer"] }
    }
  }
}
```

Klucze w `questions` to identyfikatory oryginalnych pytań. `options` musi mieć tyle samo elementów w tej samej kolejności co oryginał (`[]` dla suwaków i pytań tekstowych).

## Częste błędy

- Brak lub powtórzone `id`.
- `correctOptionIndex` poza zakresem opcji albo różny od zera dla `MULTI`, `ORDERING`, `SLIDER`, `TEXT`.
- Opcje w pytaniu `SLIDER` lub `TEXT`.
- Poprawna wartość suwaka poza siatką `step`.
- Formatowanie Markdown, komentarze lub końcowe przecinki w JSON-ie.
