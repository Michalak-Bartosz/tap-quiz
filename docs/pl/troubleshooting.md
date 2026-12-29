# Problemy z połączeniem

TapQuiz nie ma serwera gry: telefony łączą się bezpośrednio z przeglądarką prowadzącego (zob. [Łączność i TURN](concepts/connectivity.md)). Prawie każda nieudana próba dołączenia to jedna z czterech przyczyn. Znajdź poniżej komunikat, który widzisz.

```mermaid
flowchart TD
    A[Dołączanie nie działa] --> B{Komunikat?}
    B -->|Wygląda na to, że jesteś offline| C[Napraw internet w telefonie, ponowi próbę sam]
    B -->|Nie udało się połączyć z przekaźnikami| D[Zmień sieć lub wyłącz VPN]
    B -->|Nikt nie odpowiedział| E[Czy pokój jest nadal otwarty u prowadzącego?]
    B -->|Prowadzący znaleziony, połączenie zablokowane| F[Użyj Wi-Fi albo prowadzący dodaje serwer TURN]
```

## Co oznaczają komunikaty

| Komunikat | Przyczyna | Co spróbować |
| --- | --- | --- |
| „Wygląda na to, że jesteś offline” | Telefon nie ma internetu. | Włącz Wi-Fi lub dane komórkowe. TapQuiz wznowi się sam, gdy sieć wróci. |
| „Nie udało się połączyć z przekaźnikami sygnalizacyjnymi” | Publiczne przekaźniki, które przedstawiają urządzenia, są zablokowane lub nie działają (filtr szkoły lub firmy, VPN, bloker reklam, słaby zasięg). | Przełącz Wi-Fi i dane komórkowe, wyłącz VPN lub aplikację filtrującą DNS, odśwież stronę. |
| „Nikt nie odpowiedział w tym pokoju” | Przekaźniki działają, ale prowadzącego nie ma w pokoju: zamknął go, odświeża stronę albo link jest stary. | Poproś prowadzącego o sprawdzenie, czy pokój jest otwarty, i o ponowne wysłanie linku. Odświeżającego prowadzącego znajdziesz ponownie w kilka sekund. |
| „Bezpośrednie połączenie jest zablokowane” | Prowadzący został znaleziony, ale sieć (często dane komórkowe, goście Wi-Fi lub VPN) blokuje bezpośrednie WebRTC. | Dołącz do tej samej sieci Wi-Fi co prowadzący albo wyłącz VPN. Prowadzący z serwerem TURN rozwiązuje to dla wszystkich. |

## Dla graczy

- Wznawianie jest automatyczne: po krótkiej przerwie TapQuiz ponawia próbę sam, najpierw szybko, potem co kilka sekund, a także od razu, gdy telefon wróci do sieci lub strona znów jest widoczna. Twój wynik zostaje.
- Gdy widzisz **Ponów połączenie**, dotknij go, żeby spróbować od razu.
- Zostaw włączony ekran i otwartą kartę. Telefon z zablokowanym ekranem traci połączenie i wraca po odblokowaniu.
- Nie otwieraj linku w przeglądarce wbudowanej w aplikację, która blokuje WebRTC (niektóre komunikatory). Otwórz go w Chrome lub Safari.

## Dla prowadzących

- Używaj zwykłego Wi-Fi lub kabla i trzymaj kartę na pierwszym planie.
- Gdy połączenie prowadzącego zawiedzie, naciśnij **Uruchom pokój ponownie**. Pokój, jego kod i stan gry zostają, a gracze wracają sami.
- Publiczne przekaźniki bywają wolne w godzinach szczytu. Gracze w słabej sieci mogą potrzebować do pół minuty na dołączenie.
- Tam, gdzie wiele telefonów nie może się połączyć, skonfiguruj serwer TURN: zob. [Łączność i TURN](concepts/connectivity.md).
- Film z YouTube nie gra dalej niż do pierwszej minuty: YouTube robi tak niektórym przeglądarkom. TapQuiz sam próbuje ponownie (rezygnacja może potrwać do minuty), a potem proponuje **Zagraj fragment z pierwszej minuty**. Żeby tego uniknąć, użyj innej przeglądarki, wyłącz VPN albo wybierz fragment kończący się przed 1:00.

## Słabe sieci

TapQuiz jest przygotowany na niestabilne Wi-Fi: spóźniona odpowiedź jest przyjmowana w krótkim okresie karencji opartym na zmierzonym opóźnieniu, a gracz, któremu spadło połączenie, zachowuje odpowiedź i wynik. Jeśli telefony wciąż się rozłączają, poproś o podejście bliżej routera i trzymaj pokój poniżej około 40 graczy.
