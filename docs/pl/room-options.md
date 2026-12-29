# Opcje pokoju

Ekran konfiguracji pokoju ma duże wybory (solo lub drużyny, punktacja, język) oraz panel **Zaawansowane** z zasadami pokoju. TapQuiz pamięta ostatnie ustawienia na kolejną grę. W otwartym pokoju te same wybory otwiera **Zmień zasady** w poczekalni, więc między grami zmienisz je bez ponownego dołączania graczy.

{{shot:setup-advanced|Panel Zaawansowane w konfiguracji pokoju}}

## Gotowe zestawy

| Zestaw | Co zmienia |
| --- | --- |
| **Lekcja** | Filtruje wulgarne imiona, miesza odpowiedzi, ukrywa ranking między pytaniami, blokuje dołączanie po starcie. |
| **Impreza** | Miesza pytania i odpowiedzi, pokazuje ranking po każdym pytaniu, blokuje odpowiedź po pierwszym wyborze, pozwala spóźnialskim dołączyć między pytaniami. |
| **Jaka to melodia** | Odpowiada ten, kto pierwszy wciśnie buzzer; zła odpowiedź kosztuje 50% punktów; można dołączyć w trakcie. |
| **Eliminacje** | Jeden gracz naraz, 3 życia, wskazywanie następnego, finał na buzzerze od 3 graczy (inspirowane „1 z 10"). |
| **Pojedynek** | Buzzer i 1 życie; kto się pomyli, odpada, wygrywa ostatni. |
| **Szybka runda** | Wszyscy naraz, 10 s na pytanie, wymieszane pytania i odpowiedzi, bez rankingu między pytaniami. |

Ćwiczenie solo korzysta z tego samego panelu, z zasadami, które mają sens dla jednego gracza (kolejność, czas, życia, kara, cel punktowy), i ma wspólne zapisane zasady.

Pod zestawami zawsze widać jedno zdanie opisujące aktualne zasady. Wybierz zestaw, a potem dostosuj pojedyncze opcje; etykieta zmieni się na **Własne**.

Gdy dostroisz zasady po swojemu, **Zapisz te zasady** zachowa je pod nazwą obok zestawów (tylko na tym urządzeniu; małe × usuwa zapisany zestaw). Lista mieści 12 zestawów: zanim kolejny wypchnie najstarszy, apka o to zapyta. Quiz może też zawierać **Podpowiadane zasady pokoju** (ustawiane w sekcji *Dane quizu* w edytorze): są wybrane za Ciebie przy konfiguracji pokoju z tym quizem i możesz je zmienić.

## Zaawansowane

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

W panelu **Zaawansowane** wybierasz, jak odpowiada się na pytania i czy błędy kosztują życia. Te reguły można dowolnie łączyć; eliminacje w stylu „1 z 10" to tylko jedna z kombinacji.

- **Kto odpowiada**: *Zgodnie z pytaniem* (domyślnie; wybiera autor w edytorze), *Wszyscy naraz*, *Jeden gracz naraz* albo *Kto pierwszy wciśnie buzzer*. Pytania z odpowiedzią ustną zawsze idą na buzzer; kolejność i suwak nie mogą, więc przy *Kto pierwszy wciśnie buzzer* trafiają do jednego gracza.
- **Kara za złą odpowiedź** (domyślnie brak): od punktów odejmowany jest ułamek bazy za pytanie. Punkty nie spadają poniżej zera.
- **Kara za pudło na buzzerze** (domyślnie połowa): to samo dla pytań, w których gracze się zgłaszają, żeby nie opłacało się strzelać na ślepo. Własne ustawienie pytania ma pierwszeństwo.
- **Koniec gry**: ostatnie pytanie (domyślnie) albo gdy ktoś zdobędzie 3000, 5000 lub 10 000 punktów.
- **Życia na gracza** (domyślnie brak, do 5): zła lub brakująca odpowiedź kosztuje życie, gracz bez żyć ogląda, a gra kończy się, gdy został jeden; ranking: życia, potem punkty. Ktoś nowy, kto dołącza do trwającej gry, dostaje tyle żyć, ile ma najsłabszy z jeszcze grających; dołączenie w trakcie pytania nie kosztuje życia za brak odpowiedzi. Wyjście i ponowne dołączenie (także po usunięciu przez Hosta) nie oddaje żyć: gracz jest rozpoznawany po telefonie albo imieniu i ma tyle, ile miał, a gdy drużynę opuścili wszyscy, zostają jej życia.
- W **grze drużynowej** życia należą do drużyny: jedno pytanie kosztuje ją najwyżej jedno życie i tylko wtedy, gdy pomyliła się lub nie odpowiedziała ponad połowa grających, więc liczniejsza drużyna nie odpada szybciej. Na buzzerze życie kosztuje jeden zły głos, bo zgłoszenie to wybór drużyny. Gra kończy się, gdy została jedna drużyna. Przy jednym graczu naraz drużyny są pytane na zmianę, niezależnie od liczebności. Za każde pytanie drużyna dostaje średnią z tych, którzy na nie grali, a wskazać do odpowiedzi można tylko Gracza z innej drużyny. Gracz przeniesiony do innej drużyny przejmuje jej życia.
- **Kto odpowie dobrze, wskazuje następnego gracza** (przy jednym graczu naraz): poprawnie odpowiadający wybiera na telefonie, kto pyta się dalej; jeśli nikogo nie wskaże, kolejka po prostu idzie dalej.
- **Finał na buzzerze** (jeden gracz naraz, z życiami): gdy zostaje kilku graczy (wybierasz ilu, albo „Nigdy"), pytania, które aplikacja może ocenić sama (wybór, prawda/fałsz, tekst), rozstrzygane są buzzerem. Zły głos kosztuje życie, dobry daje punkty, a brak głosu nic nie kosztuje.

Na klasyczny klimat „1 z 10" wybierz *Jeden gracz naraz*, 3 życia, włączone wskazywanie i finał od 3 graczy.

## Drużyny

Wybierz **Gra drużynowa**, potem liczbę drużyn i to, czy Gracze są równoważeni automatycznie, czy wybierają dowolną drużynę przy dołączaniu; składy mogą być nierówne. Podium pokazuje ranking indywidualny i drużynowy; wynik drużyny to suma średnich z kolejnych pytań, liczonych z tych, którzy na nie grali. Drużyny, które mają na ekranie tyle samo punktów, zajmują to samo miejsce.
