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
    HA <== "3. bezpośredni kanał danych" ==> PA
    HA -. "3b. gdy bezpośrednio się nie da" .-> T
    T -.-> PA
```

1. **Sygnalizacja.** Host i Gracze spotykają się przez publiczne przekaźniki Nostr (Trystero). Sekret pokoju jest częścią linku z zaproszeniem, więc przekaźniki widzą tylko zaszyfrowane dane. Gdy przekaźniki nie działają, używane są publiczne brokery MQTT.
2. **STUN** ujawnia publiczny adres urządzenia, aby kanał danych mógł przejść przez domowe routery.
3. **Kanał danych.** Potem wszystkie komunikaty gry idą bezpośrednio między urządzeniami.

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

Pokój mieści do 60 Graczy. Host musi pozostać online; gdy się rozłączy, Gracze widzą baner ponownego łączenia i wracają, gdy Host wróci.
