# Łączność i TURN

TapQuiz nie ma serwera gry. Urządzenia łączą się bezpośrednio (peer-to-peer, WebRTC). Publiczne przekaźniki służą tylko do krótkiego „przedstawienia” urządzeń sobie.

```mermaid
flowchart TB
    subgraph Host["Host (laptop)"]
        HA[Aplikacja TapQuiz]
    end
    subgraph Player["Gracz (telefon)"]
        PA[Aplikacja TapQuiz]
    end
    R[("Publiczne przekaźniki<br/>Nostr, zapasowo MQTT")]
    S[("Serwer STUN")]
    T[("Opcjonalny przekaźnik TURN")]
    HA -. "1. znajdź się (szyfrowane)" .-> R
    PA -. "1. znajdź się (szyfrowane)" .-> R
    HA -. "2. poznaj adres publiczny" .-> S
    PA -. "2. poznaj adres publiczny" .-> S
    HA <== "3. bezpośredni kanał danych (prywatny pokój)" ==> PA
    HA -. "3b. gdy bezpośrednio się nie da" .-> T
    T -.-> PA
```

1. **Sygnalizacja.** Host i Gracze spotykają się przez publiczne przekaźniki Nostr (Trystero). Sekret pokoju jest częścią linku z zaproszeniem, więc przekaźniki widzą tylko zaszyfrowane dane. Gdy przekaźniki nie działają, używane są publiczne brokery MQTT.
2. **STUN** ujawnia publiczny adres urządzenia, aby kanał danych mógł przejść przez domowe routery.
3. **Kanał danych.** Potem wszystkie komunikaty gry idą bezpośrednio między Hostem a każdym Graczem.

## Topologia gwiazdy: recepcja i prywatne pokoje

Gracze rozmawiają tylko z Hostem, nigdy ze sobą. Zwykły pokój Trystero łączy każde urządzenie z każdym (pełna siatka), co dla 60 telefonów dawałoby 1770 połączeń. Dlatego TapQuiz używa **gwiazdy**:

```mermaid
sequenceDiagram
    autonumber
    participant P as Gracz (telefon)
    participant R as Recepcja (wspólny pokój)
    participant H as Host
    participant D as Prywatny pokój (Host i jeden Gracz)
    P->>R: Wejdź i zadzwoń dzwonkiem
    H->>P: Drzwi: nazwa prywatnego pokoju dla Ciebie
    P->>D: Wejdź do prywatnego pokoju
    H->>D: Wejdź do prywatnego pokoju
    P--xR: Opuść recepcję
    Note over H,D: Od teraz gra toczy się tylko w prywatnym pokoju
```

- Wspólna **recepcja** służy tylko do przedstawienia Gracza Hostowi. Host odpowiada prywatnym pokojem dla tego jednego Gracza, Gracz przechodzi tam i opuszcza recepcję.
- W stanie ustalonym każde połączenie to **Host z Graczem**: 60 Graczy to 60 połączeń, a nie 1770.
- Kompromis: dołączenie to dwa uściski dłoni, a masowe rozłączenie (wszyscy łączą się naraz) znów przechodzi przez recepcję. Dlatego telefony czekają losowo do 3 sekund przed ponownym połączeniem. Nieużyty prywatny pokój jest zamykany po 30 sekundach.
- Recepcja i prywatne pokoje używają tego samego klucza szyfrowania z linku zaproszenia.

## Topologia gwiazdy

Każdy Gracz łączy się wyłącznie z Hostem. Gracz „dzwoni dzwonkiem” w wspólnym pokoju recepcji, a Host odpowiada prywatnym pokojem 1:1, więc nie ma połączeń Gracz–Gracz (wcześniej była pełna siatka). Liczba połączeń rośnie liniowo z liczbą Graczy. Ponowne połączenia po zerwaniu sieci są rozrzucane w czasie do 3 sekund, żeby recepcja nie była przeciążona, gdy wielu Graczy wraca naraz.

## Kiedy potrzebny jest TURN

Większość sieci domowych i komórkowych działa samym STUN. Niektóre sieci firmowe, szkolne lub operatorów blokują połączenia bezpośrednie; Gracze widzą wtedy błąd braku połączenia z Hostem. **Przekaźnik TURN** przekazuje wtedy ruch.

## Konfiguracja TURN

TapQuiz czyta trzy zmienne czasu budowania:

| Zmienna | Znaczenie |
| --- | --- |
| `VITE_TURN_URLS` | Adresy po przecinku, np. `turn:a.relay.metered.ca:80,turns:a.relay.metered.ca:443` |
| `VITE_TURN_USERNAME` | Nazwa użytkownika przekaźnika |
| `VITE_TURN_CREDENTIAL` | Hasło przekaźnika |

Na GitHub Pages ustaw je w *Settings > Secrets and variables > Actions > Variables*; workflow wdrożenia przekazuje je do buildu. Lokalnie wpisz je w `.env.local`.

!!! warning "Te wartości są publiczne"
    Trafiają do kodu strony, więc każdy może je odczytać. Użyj darmowego konta przekaźnika (np. Metered Open Relay), którego nadużycie nie szkodzi, nigdy prywatnych danych.

## Limity

Pokój mieści do **60 Graczy**. Zalecamy **około 40**, gdy możliwe jest masowe ponowne łączenie, np. w słabej sieci Wi-Fi na miejscu: w testach obciążeniowych na jednej wspólnej 4-rdzeniowej maszynie dołączanie i odpowiadanie było szybkie do 60, ale po rozłączeniu całego pokoju 40 telefonów wracało około 18 sekund, a 60 nie wróciło w 40 sekund. Host musi pozostać online; gdy się rozłączy, Gracze widzą baner ponownego łączenia i wracają, gdy Host wróci.
