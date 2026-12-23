# Buzzer, odpowiedzi ustne i jeden gracz naraz

Każde pytanie ma ustawienie **Kto odpowiada**. Ustawiasz to przy pytaniu w edytorze albo dla całej gry w [Opcjach pokoju](room-options.md) (**Kto odpowiada**).

| Sposób | Co się dzieje |
| --- | --- |
| **Wszyscy** (domyślnie) | Wszyscy gracze odpowiadają w czasie na pytanie; im szybsza poprawna odpowiedź, tym więcej punktów. |
| **Pierwszy, kto się zgłosi** | Gracze wciskają BUZZ na telefonach. Pierwszy dostaje głos i odpowiada; zła odpowiedź wyklucza go z pytania, a buzzer znów jest uzbrojony dla pozostałych. |
| **Jeden wskazany gracz** | Odpowiada jeden gracz (po kolei, losowo albo wskazany przez poprawnie odpowiadającego), reszta patrzy. Punkty dostaje tylko on. |

## Odpowiedzi ustne

Dodaj pytanie **Odpowiedź ustna (buzzer)**, gdy odpowiedź mówi się na głos, np. „Jaka to melodia". Rozstrzyga prowadzący: gracz z głosem mówi, a prowadzący wciska **Poprawnie** lub **Błędnie**. Dodajesz części do oceny (wykonawca, tytuł, …). Widzisz je tylko Ty i oceniający, gracze nigdy; poprawne odpowiedzi pojawiają się na ekranie Hosta po zakończeniu rundy.

Oceniać może też druga osoba z telefonu: w poczekalni prowadzący kopiuje link przyciskiem **Kopiuj link oceniającego** (jest, gdy quiz ma pytanie ustne albo gra gracz bez telefonu, który może odpowiadać na głos). Oceniający na telefonie widzi poprawną odpowiedź i wydaje werdykt; TV jej nigdy nie pokazuje. Działa to także wtedy, gdy gracz bez telefonu jako jedyny dostaje pytanie z krótką odpowiedzią, suwakiem lub układaniem.

## Fizyczne guziki

Guziki BuzzerButtons podłączasz w poczekalni (**Podłącz guziki**, Chrome, Edge lub Firefox na komputerze). Guzik to osobny gracz albo dodatek do gracza z telefonem. W pytaniach na buzzerze naciśnięcie guzika działa jak BUZZ na telefonie, także jako falstart, gdy pytanie jest jeszcze czytane.

Gracza, który jest samym guzikiem, nazywa Host: stuknięcie nazwy w poczekalni otwiera pole, a nowa nazwa trafia też na wyświetlacz guzika. Przycisk obok nazwy sprawia, że guzik zamruga, więc widać, kto który trzyma.

Gracz bez telefonu odpowiada na głos, również na pytaniach, które telefon ocenia sam. Przy wyborze i prawda/fałsz Host klika kafelek, który gracz wskazał, a aplikacja ocenia go sama; inne odpowiedzi Host ocenia przyciskami **Poprawnie** i **Błędnie**. Tak samo jest, gdy taki gracz odpowiada jako jedyny wskazany: pytanie czeka na Hosta nawet po upływie czasu, a dobra odpowiedź to 1000 punktów razy mnożnik pytania. Pytania dla wszystkich naraz omijają graczy bez telefonu (nie tracą życia), a w licytacji biorą udział tylko telefony.

Przed pytaniem na buzzerze guziki odliczają 3-2-1 razem z ekranem (Master potrzebuje firmware z komendą `count`; starszy po prostu ją pomija). Poczekalnia ostrzega, gdy guzik ma słabą baterię albo nie odzywa się od ponad minuty; gracz bez telefonu z milczącym guzikiem widnieje jako poza siecią, dopóki guzik się nie odezwie. Gdy w trakcie gry wypadnie kabel, ekran Hosta o tym mówi, a gra toczy się dalej na telefonach; po ponownym podłączeniu Mastera guziki wracają.

## Czas pytania i czas na odpowiedź

Gdy gracz dostaje głos, limit czasu pytania staje. Od tej chwili gracz ma własny czas na odpowiedź (ustawiany w pytaniu, puste pole to 15 s), widoczny na ekranie Hosta, na jego telefonie i na telefonie oceniającego. Po upływie słychać sygnał. Kafelek lub tekst niewysłany do tej chwili jest automatycznie błędny; odpowiedź ustna nadal czeka na Hosta lub oceniającego, a spóźnioną warto uznać za błędną.

Po złej odpowiedzi czas pytania leci dalej od miejsca, w którym stanął (co najmniej 5 sekund, żeby inni zdążyli się zgłosić). Jeśli klip rusza od początku, pozostały czas liczy się znowu po jego końcu.

## Wybór, prawda/fałsz i tekst na buzzerze

Te pytania też mogą działać na buzzerze. Gracz z głosem wybiera kafelek lub wpisuje odpowiedź, a aplikacja ocenia ją sama. Przy kilku poprawnych zaznacza je i wysyła; wygrywa tylko komplet. Przy wyborze **Błędny kafelek znika** usuwa zły kafelek pozostałym. Pytania o kolejność i suwak nie mogą używać buzzera.

Buzzer otwiera się dopiero, gdy pytanie zdąży zostać przeczytane (ok. sekunda plus 45 ms na znak, najwyżej 9 sekund, doliczone do limitu czasu). Gracz, który wciśnie BUZZ za wcześnie, robi falstart i przez 2 sekundy nie może się zgłosić. Pytania z nagraniem i pytania ustne otwierają się od razu.

## Nagrania i licytacja

Przy nagraniu **Po złej odpowiedzi** decyduje, czy nagranie startuje od początku, czy leci dalej. **Licytacja przed nagraniem** pozwala graczom licytować, ile sekund nagrania potrzebują: wygrywa najniższa oferta, słyszy tylko tyle i odpowiada za więcej punktów (do ×2,5). Pasek na telefonach i ekranie Hosta pokazuje, ile czasu zostało na ofertę lub jej przebicie. Zła odpowiedź kosztuje więcej o ten sam mnożnik. Wymaga nagrania z ustawionym końcem lub długością.

## Punkty

Na buzzerze poprawnie odpowiadający dostaje 1000 punktów razy **Mnożnik punktów** pytania, niezależnie od trybu punktacji. Zła odpowiedź kosztuje ułamek tej kwoty: domyślnie połowę, z ustawieniem dla całego pokoju lub pytania (**Kara za złą odpowiedź**, można też wybrać brak). Przy włączonych życiach każdy zły głos kosztuje życie.

## Tryb ćwiczeniowy

[Tryb ćwiczeniowy](practice.md) to gra solo: ustawienia buzzera i jednego gracza są ignorowane, pytanie ustne pokazuje odpowiedź na życzenie, a Ty oceniasz się sam: **Zgadza się / Nie zgadza się**.
