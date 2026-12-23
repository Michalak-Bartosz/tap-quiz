# Punktacja

Każda poprawna odpowiedź jest warta do **1000 punktów × Mnożnik punktów pytania**. Zła lub brakująca odpowiedź daje 0.

## Tryby

| Tryb | Wzór |
| --- | --- |
| **Stała** | `1000 × mnożnik` za każdą poprawną odpowiedź. |
| **Dynamiczna** (domyślna) | `1000 × (0,5 + 0,5 × pozostały czas / limit czasu) × mnożnik`. Poprawna odpowiedź w ostatniej sekundzie daje nadal 50%. |

Przykład: pytanie z limitem 20 s i mnożnikiem 2, odpowiedziane poprawnie po 5 s w trybie dynamicznym, jest warte `1000 × (0,5 + 0,5 × 15/20) × 2 = 1750` punktów.

```mermaid
xychart-beta
    title "Punktacja dynamiczna, mnożnik 1, limit 20 s"
    x-axis "Czas odpowiedzi (s)" [0, 5, 10, 15, 20]
    y-axis "Punkty" 0 --> 1000
    line [1000, 875, 750, 625, 500]
```

W pytaniach z audio i wideo zegar zaczyna się liczyć dopiero po klipie, więc słuchanie nie obniża punktów. Jeśli autor włączy **Odpowiedzi od początku klipu** (domyślnie dla nowych klipów), działa to jak „Jaka to melodia”: czas płynie od startu klipu, odpowiedzi liczą się w trakcie odtwarzania, a bonus za szybkość liczy się względem długości klipu plus limitu czasu, więc najwięcej dostaje ten, kto pierwszy rozpozna utwór. Practice działa tak samo.

## Jak oceniane są odpowiedzi

- **Wybór i Prawda/Fałsz:** indeks opcji musi się zgadzać.
- **Kolejność:** cała kolejność musi być poprawna.
- **Kilka poprawnych:** zaznaczony zestaw musi być dokładnie poprawny. Jego część może dać [część punktów](#kilka-poprawnych-odpowiedzi).
- **Suwak:** wybrana wartość musi mieścić się w `tolerance` od poprawnej. Pytanie może też dawać [punkty za bliskość](#punkty-za-bliskosc-na-suwaku).
- **Tekst:** odpowiedź po pominięciu wielkości liter, akcentów i interpunkcji musi równać się jednej z akceptowanych (w dowolnym języku quizu).

## Kilka poprawnych odpowiedzi

W pytaniu **Kilka poprawnych** komplet poprawnych odpowiedzi, i nic więcej, to poprawna odpowiedź z punktami jak wyżej. Część poprawnych bez żadnej błędnej daje odpowiednią część tego, co w tej samej chwili dałby komplet (2 z 3 to dwie trzecie). Jedna błędna zeruje wynik, więc zaznaczanie wszystkiego się nie opłaca. Odpowiedź częściowa nadal liczy się jako pudło dla żyć, serii i licznika poprawnych, a gdy dała punkty, nie ma za nią kary. Na buzzerze wygrywa tylko komplet.

## Punkty za bliskość na suwaku

Autor może włączyć w pytaniu z suwakiem **Punkty za bliskość** i ustawić odległość, od której punktów już nie ma (`closeRange`, domyślnie ćwierć suwaka). Trafienie (w granicach tolerancji) daje komplet punktów jak wyżej. Nietrafiona odpowiedź daje część tego, co w tej samej chwili dałoby trafienie:

`udział = (closeRange - odległość) / (closeRange - tolerancja)`

Na przykład przy poprawnej wartości 50, tolerancji 5 i `closeRange` 25 odpowiedź 65 jest o 15 od celu i daje `(25 - 15) / (25 - 5) = 50%`. Odpowiedź 75 i dalej nie daje nic.

Bliska odpowiedź to nadal pudło: kosztuje życie, przerywa serię i nie liczy się jako poprawna. Dopóki daje punkty, nie dostaje kary za błąd. Practice i wyniki drużyn liczą te punkty tak samo. Po rundzie ekran Hosta pokazuje takie odpowiedzi osobno, na pasku „Blisko”.

## Poprawianie wyniku

Błędne rozstrzygnięcie można cofnąć, dopóki nie zacznie się następne pytanie. Pod **Popraw wynik** w podsumowaniu rundy Host może:

- **Uznać** odrzucony tekst (np. literówkę) albo **nie uznać** przyjętego. Uznany punktuje jak każda poprawna odpowiedź, według czasu wysłania; wszyscy, którzy wpisali to samo, są poprawiani razem.
- Odwrócić werdykt o odpowiedzi ustnej albo o zgłoszeniu na buzzerze. Zgłoszenie uznane po namyśle kończy na nim pytanie, więc późniejsze przestają się liczyć; cofnięcie je przywraca.
- **Anulować pytanie**: nikt nie zyskuje ani nie traci punktów, życia ani serii, a pytanie nie liczy się do statystyk. Można je przywrócić.
- **Dodać lub odjąć punkty**: po 100, każdemu, kto był w grze przy tym pytaniu (premia, kara za ściąganie). Nikt nie spadnie poniżej zera. Punkty liczą się do rankingu, progu punktowego i w całości do drużyny Gracza; zostają po poprawieniu lub anulowaniu pytania, a eksport wyników je wymienia.

Zmiany widać najpierw tylko w oknie poprawek: **Zapisz zmiany** wysyła je do pokoju, **Przywróć** je cofa, a **Wyjdź bez zmian** zamyka okno i zostawia wynik taki, jaki był.

Po zapisaniu runda jest przeliczana w całości, więc ranking, wyniki drużyn i koniec gry idą za poprawką, a telefony dostają poprawiony wynik. Gdy pytanie na buzzerze wciąż trwa, **…: jednak poprawnie** cofa ostatni werdykt „Błędnie”. Oceniający może zmienić werdykty o odpowiedziach ustnych także ze swojego telefonu. Kafelek stuknięty na telefonie ocenia sam quiz: jeśli to quiz się myli, anuluj pytanie.

## Drużyny

W grze drużynowej każdy Gracz zdobywa punkty indywidualnie. Za każde pytanie drużyna dostaje **średnią punktów tych członków, którzy na nie grali**, a jej wynik to suma z całej gry. Liczniejsza drużyna nie ma przewagi, gdy odpowiadają wszyscy, ani nie traci, gdy pytany jest jeden Gracz naraz albo gra idzie na buzzerze. Drużyny są rangowane po tym wyniku i pokazane obok rankingu indywidualnego. Gracz przeniesiony do innej drużyny zabiera ze sobą to, co jej przyniósł. Gracze są równoważeni automatycznie albo wybierają dowolną drużynę, więc składy mogą być nierówne.
