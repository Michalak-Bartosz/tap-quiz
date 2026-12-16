# Przebieg gry

Gra działa na urządzeniu Hosta, które jest jedynym źródłem prawdy. Gracze wysyłają odpowiedzi; Host je ocenia, liczy punkty i mówi wszystkim, co dalej.

## Fazy pokoju

```mermaid
stateDiagram-v2
    [*] --> LOBBY: Host tworzy pokój
    LOBBY --> QUESTION_ACTIVE: Host rozpoczyna grę
    QUESTION_ACTIVE --> ROUND_SUMMARY: koniec czasu lub wszyscy odpowiedzieli
    ROUND_SUMMARY --> QUESTION_ACTIVE: następne pytanie
    ROUND_SUMMARY --> FINAL_PODIUM: ostatnie pytanie za nami
    FINAL_PODIUM --> [*]: Host zamyka pokój
```

## Jedna runda krok po kroku

```mermaid
sequenceDiagram
    autonumber
    participant H as Host (duży ekran)
    participant P as Gracz (telefon)
    H->>P: Pytanie (treść, opcje, limit czasu)
    Note over H,P: Odliczanie trwa. Media odtwarzają się na Hoście.
    P->>H: Odpowiedź (można zmienić do końca czasu)
    H->>H: Ocena odpowiedzi, punkty, miejsca
    H->>P: Wynik rundy (poprawna odpowiedź, punkty, miejsce)
    H->>H: Podsumowanie, czekanie na Hosta
```

## Co widzi każda strona

| Moment | Host | Gracz |
| --- | --- | --- |
| Poczekalnia | Kod QR, link, lista Graczy | „Patrz na duży ekran” |
| Pytanie | Pytanie, media, pierścień odliczania, liczba odpowiedzi | Kafelki A-D (albo suwak / tekst / kolejność) |
| Podsumowanie | Poprawna odpowiedź, rozkład odpowiedzi, ranking | Dobrze czy źle, punkty, bonus za szybkość, miejsce |
| Podium | Top 3, MVP, statystyki, eksport wyników | Wynik końcowy i miejsce |

## Dołączanie i powroty

```mermaid
flowchart LR
    A[Skanuj QR lub otwórz link] --> B[Wpisz imię, wybierz drużynę]
    B --> C{Host odpowiada?}
    C -- tak --> D[Poczekalnia]
    C -- nie --> E[Błąd z przyciskiem ponowienia]
    D --> F[Gra]
    F -- zerwane połączenie --> G[Automatyczny powrót z tokenem sesji]
    G --> F
```

Gracz jest rozpoznawany po prywatnym tokenie sesji, więc odświeżenie lub krótkie rozłączenie wraca go w to samo miejsce z tym samym wynikiem. Jeśli Host zostanie otwarty w drugiej karcie, nowsza karta może przejąć pokój (najpierw pokaże się ostrzeżenie).
