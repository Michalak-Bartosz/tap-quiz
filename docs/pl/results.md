# Statystyki i eksport wyników

Po ostatnim pytaniu Host widzi **podium**, pełny ranking i **statystyki quizu**.

{{shot:podium|Podium końcowe}}

## Statystyki quizu

Dla każdego pytania zobaczysz odsetek poprawnych odpowiedzi, średni czas odpowiedzi i rozkład wyborów Graczy. Podsumowanie na górze wskazuje najtrudniejsze i najłatwiejsze pytania, więc wiesz, do czego wrócić.

{{shot:stats|Statystyki quizu pytanie po pytaniu}}

W pytaniach z suwakiem odpowiedzi są grupowane w przedziały; w pytaniach o kolejność pokazywane są najczęstsze układy; w pytaniach tekstowych zobaczysz, jakie wpisy padły. Przy buzzerze liczą się tylko Gracze, którzy zabrali głos, więc pytanie zostawione innym nie psuje nikomu skuteczności ani serii.

## Eksport wyników

Pod statystykami możesz zapisać wyniki:

- **Wyniki (CSV, arkusz)**: wiersz na Gracza i pytanie, gotowe do Excela, Arkuszy Google lub LibreOffice.
- **Pełne wyniki (JSON)**: wszystko, co zarejestrował TapQuiz, dla skryptów i innych narzędzi.
- **Eksportuj ten quiz** zapisuje sam quiz; zobacz [Import i eksport](import-export.md).

Pytania z buzzerem wypisują w JSON każde podejście do głosu (kto i jak ocenił prowadzący), a gra „1 z 10” dodaje pozostałe życia każdego gracza, także jako kolumnę w CSV.

{{shot:export|Przyciski eksportu pod statystykami}}

Wyniki zostają na urządzeniu Hosta. Nic nie jest wysyłane, więc wyeksportuj je przed kliknięciem **Zakończ**.
