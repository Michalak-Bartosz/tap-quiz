# Przegląd funkcji

<div class="grid cards" markdown>

- **Quiz na żywo bez instalacji.** Jeden ekran Hosta, do 60 telefonów (zalecane około 40), dołączanie kodem QR lub linkiem. [Prowadzenie gry](hosting.md)
- **Pięć typów pytań.** Wybór, prawda/fałsz, kolejność, suwak, tekst. [Tworzenie quizów](creator.md)
- **Quizy dwujęzyczne.** Angielski i polski w jednym quizie. [Tłumaczenia](#tumaczenia)
- **Uczciwa punktacja.** Stała lub dynamiczna, mnożnik punktów pytania. [Punktacja](concepts/scoring.md)
- **Solo i drużyny.** Ranking indywidualny i wynik drużyn. [Przebieg gry](concepts/game-flow.md)
- **Tryb ćwiczeniowy.** Gra w pojedynkę, offline, powtórka błędów. [Ćwiczenie solo](practice.md)
- **Generowanie quizów przez AI.** Kreator promptu i tolerancyjny import. [Quizy z AI](ai/index.md)
- **Prywatność z założenia.** Peer-to-peer, szyfrowanie end-to-end. [Bezpieczeństwo](concepts/security.md)

</div>

## Host i Gracz

**Host** steruje grą z dużego ekranu: poczekalnia z kodem QR, pierścień odliczania, liczba odpowiedzi, podsumowania rund, podium. **Gracze** używają telefonów jako kontrolerów z dużymi kolorowymi kafelkami (każdy ma własny kształt, więc kolor nie jest jedyną wskazówką). Zobacz [Prowadzenie gry](hosting.md) i [Dołączanie](joining.md).

## Typy pytań

Wybór, Kilka poprawnych, Prawda/Fałsz, Kolejność, Suwak i Tekst, z opcjonalnym obrazem, nagraniem audio lub wideo: wgranym albo z linku. Szczegóły w [Tworzeniu quizów](creator.md) i [formacie JSON](ai/format.md).

## Tłumaczenia

Quiz ma język bazowy i opcjonalne tłumaczenia (angielski, polski). Host wybiera język ekranu Hosta; każdy Gracz widzi własny język albo język Hosta. Odpowiedzi tekstowe są akceptowane w każdym języku quizu.

## Statystyki i eksport wyników

Po grze podium prowadzi do **statystyk quizu**: odsetek poprawnych odpowiedzi na pytanie, średni czas odpowiedzi i rozkład wybranych odpowiedzi, dzięki czemu widać, które pytania były zbyt łatwe lub zbyt trudne. Wyniki można wyeksportować jako **CSV** lub **JSON**. Zobacz [Statystyki i eksport](results.md).

## Dźwięki, efekty i wibracje

Syntezowane efekty dźwiękowe (odliczanie, dobra i zła odpowiedź, podium), animacje i konfetti ożywiają rundy. Przycisk głośnika wycisza dźwięk; telefony wibrują w kluczowych momentach, jeśli wibracje są włączone. Ustawienia (język, motyw jasny/ciemny, wibracje) są zapamiętywane na urządzeniu. Na ekranie Hosta przycisk monitora włącza **tryb projektora**: większy tekst i wysoki kontrast dla telewizora lub projektora, niezależnie od motywu jasnego/ciemnego i zapamiętany na urządzeniu. Animacje są skracane lub wyłączane, gdy urządzenie prosi o ograniczenie ruchu.

## Tryb jasny i ciemny

Ekrany Hosta i Gracza mają motyw jasny i ciemny zgodny z systemem designu TapQuiz (Ciepły Alabaster i Głęboki Jadeit w trybie jasnym, Obsydian i Miętowy Jadeit w ciemnym).

## Opcje pokoju

Gotowe zestawy (Lekcja, Impreza), limit graczy, jeden czas na wszystkie pytania, mieszanie, zasady imion i ręczna akceptacja. Zobacz [Opcje pokoju](room-options.md) oraz, o buzzerze i odpowiedziach ustnych, [Buzzer i odpowiedzi ustne](buzzer.md).

## Instalacja

TapQuiz instaluje się jak aplikacja na komputerach i telefonach, a biblioteka, studio i tryb ćwiczeniowy działają offline. Zobacz [Instalacja aplikacji](install.md).

## Niezawodność

Gracze łączą się ponownie automatycznie, Host może wznowić grę po odświeżeniu (24 godziny), a druga karta Hosta może przejąć pokój po ostrzeżeniu. Zobacz [Przebieg gry](concepts/game-flow.md).
