# Model bezpieczeństwa

TapQuiz zaprojektowano tak, by nic o Twojej grze nie leżało na serwerze.

## Dane zostają na urządzeniach

- Quizy i wgrane media są w pamięci przeglądarki (IndexedDB). Nie ma konta ani wysyłania na serwer.
- Aktywny stan Hosta jest trzymany lokalnie do 24 godzin, aby po odświeżeniu można było wznowić grę. Gracze trzymają sesję per karta.
- Telefon gracza trzyma losowy identyfikator i podaje go przy dołączaniu wyłącznie Hostowi: dzięki temu w grze z życiami wyjście i powrót nie oddaje straconych żyć.
- Import quizu jest walidowany ścisłym schematem, zanim cokolwiek zostanie zapisane.

## Szyfrowane pokoje

```mermaid
flowchart LR
    K[Host generuje losowy klucz pokoju] --> L[Klucz jest w linku zaproszenia i kodzie QR]
    L --> P[Gracze czytają klucz z linku]
    P --> E[Każda wiadomość: kompresja, potem szyfrowanie AES-GCM]
    E --> W[Przekaźniki i sieć widzą tylko szyfrogram]
```

- Każdy pokój ma losowy klucz. Jest częścią zaproszenia (po znaku `#`, więc nigdy nie trafia na serwer WWW) i jest wymagany do dołączenia; samo krótkie ID pokoju nie wystarcza.
- Wiadomości są kompresowane i szyfrowane **AES-GCM**; typ wiadomości i nadawca są uwierzytelniane.
- Rozmiary wiadomości są ograniczone, dekompresja jest limitowana, a każda przychodząca wiadomość jest walidowana schematem przed użyciem.
- Host decyduje o wszystkim: Gracze nie mogą przyznać sobie punktów, zobaczyć poprawnych odpowiedzi przed czasem ani sterować grą. Poprawne odpowiedzi i tolerancje suwaków nie opuszczają Hosta do końca rundy.

## Bezpieczeństwo strony

Wersja produkcyjna ma Content-Security-Policy. Dopuszcza połączenia `wss:` (publiczne przekaźniki to dowolne serwery) i odtwarzacze YouTube oraz SoundCloud, a poza tym tylko pliki aplikacji (czcionki są w paczce, bez zewnętrznych CDN).

## Zgłaszanie problemów

Otwórz zgłoszenie na [github.com/Michalak-Bartosz/tap-quiz](https://github.com/Michalak-Bartosz/tap-quiz/issues).
