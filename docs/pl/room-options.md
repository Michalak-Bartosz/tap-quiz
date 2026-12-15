# Opcje pokoju

Ekran konfiguracji pokoju ma duże wybory (solo lub drużyny, punktacja, język) oraz panel **Zaawansowane** z zasadami pokoju. TapQuiz pamięta ostatnie ustawienia na kolejną grę.

{{shot:setup-advanced|Panel Zaawansowane w konfiguracji pokoju}}

## Gotowe zestawy

| Zestaw | Co zmienia |
| --- | --- |
| **Lekcja** | Filtruje wulgarne imiona, miesza odpowiedzi, ukrywa ranking między pytaniami, blokuje dołączanie po starcie. |
| **Impreza** | Miesza pytania i odpowiedzi, pokazuje ranking po każdym pytaniu, pozwala spóźnialskim dołączyć między pytaniami. |
| **Jaka to melodia** | Odpowiada ten, kto pierwszy wciśnie buzzer; zła odpowiedź kosztuje 25% punktów; można dołączyć w trakcie. |
| **Eliminacje** | Jeden gracz naraz, 3 życia, wskazywanie następnego, finał na buzzerze od 3 graczy (inspirowane „1 z 10"). |
| **Pojedynek** | Buzzer i 1 życie; kto się pomyli, odpada, wygrywa ostatni. |
| **Szybka runda** | Wszyscy naraz, 10 s na pytanie, wymieszane pytania i odpowiedzi, bez rankingu między pytaniami. |

Pod zestawami zawsze widać jedno zdanie opisujące aktualne zasady. Wybierz zestaw, a potem dostosuj pojedyncze opcje; etykieta zmieni się na **Własne**.

Gdy dostroisz zasady po swojemu, **Zapisz te zasady** zachowa je pod nazwą obok zestawów (tylko na tym urządzeniu; małe × usuwa zapisany zestaw). Quiz może też **podpowiadać zasady** (ustawiane w szczegółach quizu w edytorze): są wybrane za Ciebie przy konfiguracji pokoju z tym quizem i możesz je zmienić.

## Zasady zaawansowane

| Opcja | Efekt |
| --- | --- |
| Limit graczy | Od 10 do 60 Graczy (zalecane około 40; zobacz [Łączność](concepts/connectivity.md)). Nadmiarowi Gracze zobaczą „Osiągnięto limit graczy”. |
| Czas na pytanie | Limit z każdego pytania albo jeden limit dla całego quizu. |
| Zakończ pytanie, gdy wszyscy odpowiedzą | Domyślnie włączone. Pytanie kończy się, gdy odpowiedzą wszyscy połączeni Gracze; rozłączeni nie są czekani, a limit czasu nadal obowiązuje. |
| Blokuj dołączanie po starcie gry | Wyłączone pozwala spóźnialskim dołączyć między pytaniami. |
| Losowa kolejność pytań / odpowiedzi | Inna kolejność w każdej grze. Mieszanie odpowiedzi dotyczy tylko pytań wyboru. |
| Pokazuj ranking po każdym pytaniu | Wyłącz, aby zachować napięcie do podium. |
| Wymagaj unikalnych imion | Gracze nie mogą zająć nazwy, która już jest użyta. |
| Filtruj wulgarne imiona | Blokuje niecenzuralne nazwy na ekranie dołączania. |
| Ręcznie akceptuj graczy | Nowi Gracze czekają, aż klikniesz **Akceptuj** w poczekalni (lub **Odrzuć**). |

!!! tip "Lekcja w klasie"
    Użyj zestawu **Lekcja**, włącz **Ręcznie akceptuj graczy** i pokaż kod QR lub link tylko klasie. Zobacz też [Model bezpieczeństwa](concepts/security.md).

## Kto odpowiada i życia

W **Zasadach zaawansowanych** wybierasz, jak odpowiada się na pytania i czy błędy kosztują życia. Te reguły można dowolnie łączyć; eliminacje w stylu „1 z 10" to tylko jedna z kombinacji.

- **Kto odpowiada**: *Zgodnie z pytaniem* (domyślnie; wybiera autor w edytorze), *Wszyscy naraz*, *Jeden gracz naraz* albo *Kto pierwszy wciśnie buzzer*. Pytania z odpowiedzią ustną zawsze idą na buzzer; kolejność i suwak nie mogą, więc przy *Kto pierwszy wciśnie buzzer* trafiają do jednego gracza.
- **Kara za złą odpowiedź** (domyślnie brak): od punktów odejmowany jest ułamek bazy za pytanie; własne ustawienie pytania z buzzerem ma pierwszeństwo. Punkty nie spadają poniżej zera.
- **Koniec gry**: ostatnie pytanie (domyślnie) albo gdy ktoś zdobędzie 3000, 5000 lub 10 000 punktów.
- **Życia na gracza** (domyślnie brak, do 5): zła lub brakująca odpowiedź kosztuje życie, gracz bez żyć ogląda, a gra kończy się, gdy został jeden; ranking: życia, potem punkty.
- W **grze drużynowej** życia należą do drużyny: co stracą jej członkowie, schodzi ze wspólnych żyć, a gra kończy się, gdy została jedna drużyna. Wynik drużyny to nadal średnia na gracza.
- **Kto odpowie dobrze, wskazuje następnego gracza** (przy jednym graczu naraz): poprawnie odpowiadający wybiera na telefonie, kto pyta się dalej; jeśli nikogo nie wskaże, kolejka po prostu idzie dalej.
- **Finał na buzzerze** (jeden gracz naraz, z życiami): gdy zostaje kilku graczy (wybierasz ilu, albo „Nigdy"), pytania, które aplikacja może ocenić sama (wybór, prawda/fałsz, tekst), rozstrzygane są buzzerem. Zły głos kosztuje życie, dobry daje punkty, a brak głosu nic nie kosztuje.

Na klasyczny klimat „1 z 10" wybierz *Jeden gracz naraz*, 3 życia, włączone wskazywanie i finał od 3 graczy.

## Format „1 z 10"

W **Zasadach zaawansowanych** możesz zmienić **Format** z klasycznego na **1 z 10**, czyli eliminacje z życiami.

- Każdy gracz zaczyna z wybraną liczbą **żyć** (1-5). Pytania trafiają do **jednego gracza naraz**, po kolei; zła lub brak odpowiedzi kosztuje życie, a gracz bez żyć ogląda grę.
- Przy włączonej opcji **Kto odpowie dobrze, wskazuje następnego gracza** poprawnie odpowiadający wybiera na telefonie, kto pyta się dalej; jeśli nikogo nie wskaże, kolejka po prostu idzie dalej.
- **Finał na buzzerze**: gdy zostaje kilku graczy (domyślnie 3, albo „Nigdy"), pytania, które aplikacja może ocenić sama (wybór, prawda/fałsz, tekst), rozstrzygane są buzzerem. Zły głos kosztuje życie, dobry daje punkty, a brak głosu nic nie kosztuje.
- Gra kończy się, gdy zostaje jeden gracz; ranking: życia, potem punkty. Pytania z odpowiedzią ustną są w tym formacie pomijane.

## Drużyny

Wybierz **Gra drużynowa**, potem liczbę drużyn i to, czy Gracze są równoważeni automatycznie, czy wybierają drużynę przy dołączaniu. Podium pokazuje ranking indywidualny i drużynowy; wynik drużyny to średnia punktów na gracza.
