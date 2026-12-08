# Offline i PWA

TapQuiz to Progressive Web App. Po pierwszej wizycie powłoka aplikacji jest w pamięci podręcznej service workera, więc biblioteka, edytor i **tryb treningowy** działają bez internetu. Prowadzenie gry na żywo nadal wymaga połączenia, aby Gracze mogli dotrzeć do Hosta.

```mermaid
flowchart TD
    V[Odwiedzasz aplikację] --> I[Instaluje się service worker]
    I --> C[(Pamięć podręczna: powłoka i zasoby)]
    C --> O{Offline?}
    O -- tak --> L[Biblioteka, edytor, trening działają]
    O -- nie --> G[Działa też prowadzenie i dołączanie]
    N[Wdrożono nową wersję] --> W[Aktualizacja czeka w tle]
    W --> B[Baner: Nowa wersja jest gotowa]
    B --> R[Klikasz Przeładuj, żadna gra nie jest przerwana]
```

- **Instalacja:** użyj opcji *Zainstaluj aplikację* w przeglądarce (lub przycisku w aplikacji, gdzie jest dostępny), aby dostać ikonę i okno pełnoekranowe.
- **Aktualizacje:** nowa wersja nigdy nie zastępuje trwającej gry. Pojawia się baner, a aktualizacja wchodzi po kliknięciu **Przeładuj**.
- **Dokumentacja:** ta dokumentacja jest osobna od aplikacji. Service worker celowo nie obsługuje `/docs/`, więc zawsze ładuje się z sieci.
