# Architektura

Ta strona jest dla osób rozwijających projekt: jak zorganizowany jest kod i jak gra przepływa między Hostem a Graczami. Widok z perspektywy użytkownika opisują [Przebieg gry](game-flow.md) i [Łączność i TURN](connectivity.md).

## Dwie role, jedna aplikacja

TapQuiz to jedna paczka React + TypeScript + Vite. Rola wynika z adresu URL i z tego, co robi użytkownik:

- **Host** (laptop lub projektor). Jest właścicielem Pokoju. Odmierza czas, ocenia odpowiedzi, liczy punkty, trzyma jedyny wiążący `RoomSnapshot` i zapisuje go, żeby po odświeżeniu można było wznowić grę.
- **Gracz** (telefon). Cienki kontroler. Przechowuje tylko ostatni `PlayerRoomSnapshot` od Hosta i odpowiedź, którą właśnie wybiera lub wpisuje.

Nie ma serwera gry. Źródłem prawdy jest Host, a Gracze nigdy nie rozmawiają ze sobą.

```mermaid
flowchart LR
    subgraph Host["Karta Hosta"]
        HUI[Ekrany Hosta]
        HM[useHostRoom + hostMessages]
        HS[(RoomSnapshot)]
        HL[(localStorage: sesja Hosta)]
        HUI --> HM --> HS
        HS -. zapis, łączony .-> HL
    end
    subgraph Player["Karta Gracza"]
        PUI[Ekrany Gracza]
        PM[usePlayerRoom + playerMessages]
        PS[(PlayerRoomSnapshot)]
        PSS[(sessionStorage: sesja Gracza)]
        PUI --> PM --> PS
        PS -.-> PSS
    end
    HM <== "szyfrowany kanał danych (WebRTC przez Trystero)" ==> PM
```

## Transport

- `src/net/p2p.ts` opakowuje Trystero. `RoomPeer` i `RoomConnection` ukrywają szczegóły sygnalizacji (przekaźniki Nostr, zapas MQTT, STUN/TURN). Gracze najpierw spotykają Hosta we wspólnym pokoju *recepcji*, a potem są przenoszeni do pokoju prywatnego, więc topologia to gwiazda, nie pełna siatka.
- `src/net/transport.ts` definiuje protokół. Każda wiadomość to `Envelope` walidowany przez zod; ładunek jest kompresowany (`fflate`) i szyfrowany AES-GCM kluczem Pokoju z linku zaproszenia. `createOrderedReceiver` odrzuca spóźnione lub powtórzone wiadomości, a limity rozmiaru (`MAX_ENVELOPE_PAYLOAD_CHARS`, `MAX_DECOMPRESSED_BYTES`) chronią Hosta przed zbyt dużymi danymi.
- `src/net/reconnect.ts` zawiera czyste reguły ponawiania połączenia po jego utracie.
- Puls Hosta: Host wysyła `PING`, Gracze odpowiadają `PONG`; `PRESENCE_POLL_MS` i `PRESENCE_TIMEOUT_MS` (`src/app/constants.ts`) decydują, kiedy Gracz jest uznany za rozłączonego.

## Stan Pokoju

- `RoomSnapshot` (`src/domain.ts`) to cały Pokój: faza (`LOBBY`, `QUESTION_ACTIVE`, `ROUND_SUMMARY`, `FINAL_PODIUM`), quiz, gracze, drużyny, odpowiedzi, opcje, czas.
- `src/game/roomSnapshots.ts` zamienia go na inne postaci, wyłącznie czystymi funkcjami: `toPlayerSnapshot` (to, co może zobaczyć jeden Gracz; nie zawiera odpowiedzi innych ani poprawnej odpowiedzi przed końcem rundy), `toPersistedHostState` / `roomSnapshotFromHostState` (zapis i odtworzenie), liczniki i `removeRoomPlayer`.
- `src/game/scoring.ts` i funkcje rankingu w `src/domain.ts` liczą punkty, bonus za szybkość, serie, MVP i podium.
- Aktualizacje są **łączone** (`src/host/hostSync.ts`): seria odpowiedzi daje jedną rozsyłkę (ok. 120 ms), jedno odświeżenie UI (80 ms) i jeden zapis (500 ms) zamiast pracy na każdą wiadomość. Gracz dostaje nowy snapshot tylko wtedy, gdy jego zserializowana postać się zmieniła.

## Przepływ wiadomości

```mermaid
sequenceDiagram
    participant P as Gracz
    participant H as Host
    P->>H: JOIN / RECONNECT (pseudonim, drużyna lub token sesji)
    H->>H: admitPlayer (limity, duplikaty nazw, akceptacja)
    H-->>P: JOIN_ACK (token sesji, snapshot) lub błąd z errorCode
    loop przy każdej zmianie Pokoju
        H-->>P: STATE (PlayerRoomSnapshot)
    end
    H-->>P: QUESTION_START (limit czasu, czas startu do korekty zegara)
    P->>H: SUBMIT_ANSWER
    H-->>P: TIME_UP, ROUND_SUMMARY (punkty, miejsce), potem PODIUM_READY
```

Obsługa wiadomości to funkcje przyjmujące obiekt kontekstu: `src/host/hostMessages.ts` (strona Hosta), `src/player/playerMessages.ts` (strona Gracza), `src/host/hostJoin.ts` (zasady przyjmowania). Hooki `useHostRoom` i `usePlayerRoom` zarządzają połączeniami, licznikami i efektami, a `useAppModel` łączy je z `useQuizLibrary` (biblioteka, import, szkice) w jeden obiekt dla `App.tsx`. Wspólny stan jest podzielony domenowo w `src/app/state/` (ustawienia, biblioteka, edytor, nawigacja, ustawienia pokoju, Host, Gracz, preload mediów) i składany w `useAppState`; każdy kontroler deklaruje używany wycinek jako typ `Pick<AppState, …>`. `useQuizLibrary` łączy moduły z `src/app/library/` (`useLibraryPersistence`, `useEditorSession`, `quizImport`, `quizExport`), a czyste kroki dołączania do pokoju (`resolveJoinInput`, `peerFailureAction`) leżą w `src/player/connect/` z testami jednostkowymi.

## Struktura katalogu src

| Ścieżka | Zawartość |
|---|---|
| `src/domain.ts` (barrel), `src/quiz/` (`quizSchema`, `questionTypes`, `translations`, `quizStats`, ikony), `src/game/` (`roomSchema`, `scoring`) | Schematy zod, typy i czysta logika gry (bez Reacta) |
| `src/game/roomSnapshots.ts`, `gameResults.ts`, `quizStats.ts`, `roomOptions.ts` | Projekcje Pokoju, wyniki, statystyki, opcje Pokoju |
| `src/net/p2p.ts`, `transport.ts`, `reconnect.ts` | Sieć i protokół |
| `src/media/`, `src/demo/` | Odtwarzacze klipów i obrazów, pomocnicze funkcje mediów; wbudowane quizy demo |
| `src/app/` | Model aplikacji: hooki, storage, obsługa wiadomości, routing ekranów, stałe |
| `src/screens/` | Jeden komponent na ekran (Host, Gracz, biblioteka, ustawienia, edytor, AI, ćwiczenie) |
| `src/components/` | Współdzielone elementy, np. `AnswerOption`, `Podium`, `CountdownRing` |
| `src/editor/`, `src/practice/`, `src/ai/` | Obszary ładowane na żądanie, każdy z własnym CSS |
| `src/ui/` | Elementy bazowe: `Select`, `ActionMenu`, `Icon`, powiadomienia (toasty i okna potwierdzeń) |
| `src/i18n/` | Teksty EN i PL oraz pomocniki `translate` i formatowania |
| `src/audio/` | Dźwięki syntezowane w WebAudio (bez plików audio) |
| `src/styles/` | Globalny CSS: najpierw `tokens.css` (tokeny designu, zob. system designu), potem czcionki i pliki funkcji |
| `pwa/` | Szablon service workera i wtyczka Vite uzupełniająca listę precache |
| `tests/` | `e2e` (Playwright, transport próbny), `visual` (zrzuty i axe), `docs-screenshots` |

Ekrany edytora, quizu AI i ćwiczenia oraz biblioteka P2P to osobne paczki ładowane na żądanie, dzięki czemu pierwsze wyświetlenie biblioteki jest lekkie.

## Zapis danych

| Dane | Gdzie | Uwagi |
|---|---|---|
| Biblioteka quizów | IndexedDB (`tapquiz_library_v1`) | Walidowana zod przy odczycie; jednorazowo przenoszona ze starej kopii w `localStorage`, którą usuwamy dopiero po weryfikacji; nieczytelne dane są zachowywane, nigdy nadpisywane |
| Ustawienia, opcje Pokoju | `localStorage` (klucze `tapquiz_*_v1`) | Walidowane zod przy odczycie |
| Aktywna sesja Hosta | `localStorage` | Ważna 24 godziny, pozwala wznowić grę po odświeżeniu |
| Sesja Gracza | `sessionStorage` | Osobna dla karty; umożliwia powrót z tokenem sesji |
| Wgrane media | IndexedDB | Nigdy nie trafiają na serwer |

## Testy

- `npm test`: testy jednostkowe (Vitest) dla domeny, transportu, snapshotów i storage.
- `npm run test:e2e`: Playwright z transportem próbnym, więc Host i Gracze działają w jednej przeglądarce bez sieci.
- `npm run test:visual`: każdy ekran i stan w rozmiarach telefonu, komputera i TV (reguły układu i dostępności) oraz zrzuty wzorcowe kluczowych ekranów. Wymagane na PR-ach zmieniających wygląd (zob. `tests/visual/README.md`).
