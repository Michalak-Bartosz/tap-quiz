# Prowadzenie gry

**Host** to urządzenie, na którym działa gra, zwykle laptop podłączony do telewizora lub projektora. Prowadzi punktację, ocenia odpowiedzi i pokazuje pytania. Gracze potrzebują tylko telefonu.

```mermaid
flowchart LR
    A[Wybierz quiz] --> B[Skonfiguruj pokój]
    B --> C[Utwórz pokój: kod QR i link]
    C --> D[Gracze dołączają do poczekalni]
    D --> E[Rozpocznij grę]
    E --> F[Pytanie, potem podsumowanie rundy]
    F -- kolejne pytania --> E2[Następne pytanie]
    E2 --> F
    F -- ostatnie pytanie --> G[Podium, statystyki, eksport]
```

## 1. Wybierz quiz

Otwórz TapQuiz na urządzeniu Hosta. **Biblioteka** pokazuje [quizy demo](demo-quizzes.md) i Twoje własne. Wybierz kartę, a potem kliknij **Skonfiguruj pokój**.

{{shot:library|Biblioteka quizów z kartą quizu o kosmosie}}

## 2. Skonfiguruj pokój

{{shot:setup|Konfiguracja pokoju: tryb gry, punktacja i gotowe zestawy}}

- **Jak chcecie grać?** („Każdy gra dla siebie” albo „Gra drużynowa”). W grze drużynowej ustaw liczbę drużyn oraz to, czy Gracze są równoważeni automatycznie, czy wybierają drużynę przy dołączaniu.
- **Punktacja.** *Stała*: 1000 punktów za poprawną odpowiedź. *Dynamiczna*: szybsza odpowiedź daje więcej punktów. Zobacz [Punktacja](concepts/scoring.md).
- **Gotowe zestawy** i panel **Zaawansowane** z zasadami, np. limit graczy, jeden czas na wszystkie pytania, mieszanie, zasady imion i ręczna akceptacja. Zobacz [Opcje pokoju](room-options.md).
- **Język quizu na ekranie Hosta.** Jeśli quiz ma tłumaczenia, wybierz język ekranu Hosta i to, czy Gracze widzą własny język, czy język Hosta.

## 3. Otwórz poczekalnię

Kliknij **Utwórz pokój**. W poczekalni zobaczysz **kod QR** i link; Gracze dołączają jednym z nich. Użyj **Kopiuj link** (lub **Udostępnij link**, jeśli urządzenie to oferuje), aby wysłać zaproszenie osobom, które nie mogą zeskanować kodu.

{{shot:lobby|Poczekalnia z kodem QR i trzema Graczami}}

Gracza możesz usunąć przyciskiem obok jego imienia. Nad listą widać, co będzie grane: **Zmień quiz** i **Zmień zasady** (także drużyny, punktacja i język) działają od razu, a gracze zostają w pokoju. Ustawiony limit graczy i zatwierdzanie dołączeń zostają, także gdy nowy quiz ma własne zasady. Gdy wszyscy są na miejscu, kliknij **Rozpocznij grę**.

## 4. Prowadź pytania

Każde pytanie ma limit czasu. Ekran Hosta pokazuje pytanie, media, pierścień odliczania i liczbę Graczy, którzy już odpowiedzieli. Runda kończy się po upływie czasu lub gdy wszyscy odpowiedzą; możesz też kliknąć **Zakończ pytanie**.

{{shot:host-question|Ekran Hosta podczas pytania}}

Po każdej rundzie Host widzi poprawną odpowiedź, rozkład odpowiedzi i ranking. Gdy będziesz gotów, kliknij **Następne pytanie**.

{{shot:host-round|Podsumowanie rundy z rozkładem odpowiedzi}}

## Klipy multimedialne i tryb kinowy

Pytania z klipem audio lub wideo mają kompaktowy pasek sterowania: odtwarzanie/pauza, pasek przewijania ograniczony do klipu, czas, głośność, prędkość i (filmy z sieci) napisy, a po zakończeniu klipu przycisk **Odtwórz klip ponownie**. Skróty: **Spacja** odtwarzanie/pauza, **R** powtórz, **M** wyciszenie, **←/→** przewinięcie o 5 s. Film z sieci jest zasłonięty, dopóki się ładuje, więc miniatura i tytuł niczego nie zdradzają; jeśli po kilku sekundach nie ruszy, pojawia się sam odtwarzacz, żeby pominąć reklamę albo włączyć go ręcznie. Przy włączonym odliczaniu „Przygotuj się” klip wczytuje się w jego trakcie, więc rusza, gdy tylko pytanie się otworzy.

**Tryb kinowy** oddaje całą scenę mediom, a odpowiedzi czekają. Gdy gra film, włącza się sam; klipy z samym dźwiękiem i obrazy zostają obok odpowiedzi, chyba że autor pytania zaznaczył **Zacznij w trybie kinowym** (film można w ten sam sposób odznaczyć). W każdej chwili przełączysz go przyciskiem lub klawiszem **F**; wybór dotyczy jednego pytania. Tryb ćwiczeniowy ma te same skróty.

Obrazy działają tak samo: kliknij lub stuknij obraz (albo **F**), by wypełnił ekran, **Esc** wraca do odpowiedzi. Powiększysz go **Ctrl/⌘ + kółkiem** (w trybie kinowym samym kółkiem), gestem szczypania lub klawiszami **+** / **-** (obraz z powiększeniem na starcie otwiera się przybliżony, a **-** lub **0** pokazuje całość; w podsumowaniu odpowiedzi obraz zostaje na ekranie i sam płynnie oddala się do pełnego kadru, chyba że autor odznaczył **Po odpowiedzi oddal obraz**, także w Practice); przesuwasz przeciąganiem lub strzałkami, **0** albo mały przycisk resetu przywraca widok. Obraz, który się nie wczyta, pokazuje komunikat z przyciskiem **Spróbuj ponownie**, a obraz następnego pytania jest pobierany z wyprzedzeniem.

## 5. Podium, statystyki i eksport

Po ostatnim pytaniu **podium** pokazuje zwycięzców i pełny ranking. Niżej znajdziesz [statystyki quizu i eksport wyników](results.md). **Zagraj jeszcze raz** wraca z tymi samymi graczami do poczekalni z wyzerowanymi wynikami, więc nikt nie skanuje kodu od nowa; tam możesz też [wybrać inny quiz lub zasady](#3-otworz-poczekalnie). Przycisk jest zawsze na dole ekranu, obok **Zakończ**, które zamyka pokój.

{{shot:podium|Podium końcowe}}

## Wskazówki

- Trzymaj kartę Hosta otwartą i widoczną w trakcie gry. Jeśli Host się odświeży, pokój można wznowić z banera w bibliotece (stan jest pamiętany 24 godziny). Otwarte pytanie wraca zapauzowane z czasem, który został: naciśnij **Wznów**, gdy telefony wrócą.
- Telefon lub tablet użyty jako ekran Hosta usypia stronę, gdy przejdziesz do innej aplikacji, odbierzesz połączenie albo zablokujesz ekran. Otwarte pytanie pauzuje się przy wyjściu, więc nikt nie traci czasu: po powrocie naciśnij **Wznów**.
- Połączenia są peer-to-peer (WebRTC). W bardzo restrykcyjnych sieciach może być potrzebny przekaźnik TURN; zobacz [Łączność i TURN](concepts/connectivity.md).
- Dźwięk wyciszysz przyciskiem głośnika na górnym pasku. Motyw jasny/ciemny i język interfejsu są na tym samym pasku.
- Chcesz sprawdzić quiz przed lekcją lub imprezą? Użyj [trybu ćwiczeniowego](practice.md).
