# Tworzenie quizów

Kliknij **Utwórz quiz** w bibliotece, aby otworzyć studio quizów. Wszystko zapisuje się na Twoim urządzeniu (w pamięci przeglądarki); nic nie jest wysyłane na serwer.

Aplikacja po cichu prosi przeglądarkę o trwałe przechowywanie danych (żeby nie zostały usunięte, gdy urządzeniu brakuje miejsca). Niektóre przeglądarki mogą raz zapytać o zgodę; odmowa nic nie psuje, ale warto od czasu do czasu wyeksportować kopię zapasową.

```mermaid
flowchart LR
    A[Utwórz quiz] --> B[Tytuł, ikona, kolor]
    B --> C[Dodaj pytania]
    C --> D[Opcjonalnie: tłumaczenie]
    D --> E[Zapisz quiz]
    E --> F[Ćwicz solo albo skonfiguruj pokój]
```

Studio ma listę pytań po lewej, edytor pośrodku i podgląd na żywo po prawej (przełączany między ekranem Hosta a telefonem Gracza). Edytor ostrzega o wszystkim, co uniemożliwiłoby grę, a Twoja praca jest zachowywana jako wersja robocza w trakcie pisania. Jeśli ten sam quiz zapisano w międzyczasie (np. w drugiej karcie), zapis najpierw pyta: nadpisać tamtą wersję, zapisać swoją jako kopię czy edytować dalej.

{{shot:editor-choice|Studio quizów podczas edycji pytania wyboru}}

## Podstawy

Nadaj quizowi **Tytuł quizu**, opcjonalny **Krótki opis**, **Język quizu** bazowy oraz wybierz ikonę i kolor karty. W sekcji **Dane quizu** wybierzesz też **Podpowiadane zasady pokoju** quizu (np. Jaka to melodia albo Eliminacje): prowadzący zobaczy je zaznaczone w konfiguracji i może je zmienić. Na końcu strony jest podsumowanie typów pytań, mediów i pytań z buzzerem.

## Pytania

Dodawaj pytania przyciskiem **Dodaj pytanie** (więcej typów jest pod **Więcej typów pytań**); zmieniaj ich kolejność lub duplikuj na liście pytań (na telefonie w zakładce **Pytania**). Strzałki ← i → nad pytaniem otwierają poprzednie i następne. Każde pytanie ma treść, **Limit czasu** (5-120 s) i **Mnożnik punktów** (współczynnik punktów bazowych).

| Typ | Opis |
| --- | --- |
| Wybór | 2-4 odpowiedzi, jedna poprawna. |
| Kilka poprawnych | Wybór odpowiedzi z zaznaczonym **Więcej niż jedna poprawna**: 2-4 odpowiedzi, co najmniej dwie poprawne; gracze zaznaczają wszystkie i wysyłają. Trafienie tylko części poprawnych daje [część punktów](concepts/scoring.md#kilka-poprawnych-odpowiedzi), jedna błędna zeruje. |
| Prawda / Fałsz | Dokładnie dwie odpowiedzi. |
| Kolejność | 2-4 elementy wpisane w poprawnej kolejności; Gracze widzą je pomieszane. |
| Suwak | Zakres liczbowy, krok, poprawna wartość i tolerancja, opcjonalnie punkty za bliskość. |
| Tekst | Gracze wpisują odpowiedź; dodaj wszystkie akceptowane warianty i synonimy. |

=== "Kolejność"

    Wpisz elementy w poprawnej kolejności. Gracze dostaną je pomieszane.

    {{shot:editor-ordering|Edycja pytania o kolejność}}

=== "Suwak"

    Ustaw zakres i krok, poprawną wartość oraz to, jak bardzo odpowiedź może się mylić i nadal być zaliczona. **Punkty za bliskość** nagradzają też bliskie odpowiedzi: [im bliżej, tym więcej](concepts/scoring.md#punkty-za-bliskosc-na-suwaku).

    {{shot:editor-slider|Edycja pytania z suwakiem}}

=== "Tekst"

    Wypisz wszystkie akceptowane odpowiedzi. Dopasowanie ignoruje wielkość liter, akcenty i interpunkcję.

    {{shot:editor-text|Edycja pytania tekstowego}}

Opcjonalne media: obraz (kliknij go w edytorze, by zaznaczyć, gdzie jest temat: tam celuje powiększenie i małe miniatury; ustaw powiększenie na starcie, by obraz otwierał się z bliska w tym punkcie, z podglądem tego, co Host pokaże na początku, np. do pytań „Z jakiego filmu jest ten kadr?”; dodaj krótki opis dla czytników ekranu), klip audio lub wideo z czasem startu i końca: plik osadzony do 2 MiB, przesłany do 10 MiB albo link. Wklej go w jedno pole **Wklej link**, a apka sama rozpozna, co to jest: filmy YouTube i YouTube Music, utwory z SoundCloud i Jamendo, strony plików z Wikimedia Commons i Wikipedii oraz bezpośrednie linki do plików. Utwór z SoundCloud gra jako sam dźwięk, z zakrytym odtwarzaczem, żeby tytuł się nie zdradził; część komercyjnych utworów ma tam tylko 30-sekundową próbkę, a właściciel może zabronić odtwarzania poza serwisem. Linki z innych serwisów (Spotify i podobne) są odrzucane z wyjaśnieniem. **Usuń nagranie** zdejmuje je z pytania. Dla filmu z sieci wybierasz tryb: obraz i dźwięk, tylko dźwięk (obraz pozostaje zasłonięty, na ekranie Hosta i w Practice tak samo) albo tylko obraz (wyciszony). Link z serwisu muzycznego domyślnie daje tylko dźwięk. Edytor ostrzega, gdy właściciel nie zezwala na osadzanie filmu. **Zacznij w trybie kinowym** decyduje, czy obraz lub film sam wypełnia ekran Hosta (domyślnie tylko filmy), a pod powiększeniem na starcie **Po odpowiedzi oddal obraz** decyduje, czy podsumowanie pokaże cały obraz, czy zostawi go wykadrowanym.

**Dodawanie mediów.** Upuść lub wklej obraz, plik audio lub wideo albo link w dowolnym miejscu edytora: trafi do otwartego pytania, a **Cofnij** to wycofa. Obraz z linku jest kopiowany do quizu, gdy strona na to pozwala; w przeciwnym razie zostaje linkiem i edytor o tym mówi. Na telefonie wklej link w polu **Wklej link**.

**Przycinanie nagrania.** Pod odtwarzaczem w edytorze (dla filmu z sieci najpierw naciśnij **Posłuchaj i przytnij**) całe nagranie to jedna oś: przeciągnij jej dwa uchwyty tam, gdzie fragment ma się zacząć i skończyć, albo przeciągnij środek, aby przesunąć go w całości. **Odsłuchaj fragment** gra tylko tę część. Pola **Początek** i **Koniec** przyjmują sekundy albo `1:30`, pusty **Koniec** gra do końca nagrania, a link wskazujący moment (`?t=43`) zaczyna tam fragment.

## Tłumaczenia

Dodaj drugi język, aby grać w ten sam quiz po polsku i angielsku. Kolejność odpowiedzi jest taka sama we wszystkich językach, więc punktacja się nie zmienia. Gracze widzą własny język (lub język Hosta, zależnie od ustawień pokoju). Pasek języków pokazuje, ile z każdego tłumaczenia jest gotowe. Język dodany, ale całkiem pusty, nie jest oferowany przy ustawianiu pokoju; każde puste pole wraca do tekstu oryginału.

{{shot:editor-translations|Tłumaczenie quizu na angielski z podglądem na żywo}}

## Skróty klawiszowe

Naciśnij **?** w studiu (albo przycisk z klawiaturą), aby je zobaczyć. Gdy otwarte jest okno dialogowe, skróty są wstrzymane.

| Klawisze | Działanie |
| --- | --- |
| Ctrl+S | Zapisz quiz |
| Ctrl+Z / Ctrl+Shift+Z | Cofnij / ponów (poza polami tekstowymi; pola tekstowe używają własnego cofania przeglądarki) |
| Ctrl+Enter | Dodaj pytanie |
| Ctrl+D | Duplikuj pytanie |
| Alt+Delete | Usuń pytanie |
| Alt+↑ / ↓ | Poprzednie / następne pytanie |
| Alt+Shift+↑ / ↓ | Przesuń pytanie w górę / w dół |

## Szybciej: niech napisze to AI

Użyj **Generuj z AI** (w bibliotece albo w edytorze, by przepisać quiz lub dodać pytania), zbuduj prompt, wklej go do asystenta AI i użyj odpowiedzi. Zobacz [Quizy z AI](ai/index.md).

## Co dalej

- Sprawdź quiz samodzielnie w [trybie ćwiczeniowym](practice.md).
- Przenieś go na inne urządzenie: [Import i eksport](import-export.md).
- Poprowadź go dla grupy: [Prowadzenie gry](hosting.md).
