# Import i eksport

## Eksport

Na karcie quizu otwórz menu **Więcej akcji** (trzy kropki):

- **Eksportuj plik (JSON)** zapisuje plik `.json` (sama treść quizu);
- **Eksportuj ZIP** zapisuje paczkę z manifestem i przesłanymi plikami audio/wideo.

## Import

Otwórz **Inne sposoby dodania quizu**, kliknij **Importuj quiz** i wybierz plik `.json` lub `.zip`. Plik może zawierać jeden quiz albo tablicę quizów. Importowane quizy dostają nowy identyfikator, więc import nigdy nie nadpisuje istniejącego quizu. Jeśli w bibliotece jest już quiz o tym samym tytule, zaimportowany dostaje numer, np. „Kosmos (2)”. Zaimportowany quiz zostaje zaznaczony, a lista przewija się do niego. Pliki większe niż 200 MB są odrzucane. Jeśli w ZIP-ie brakuje pliku multimedialnego, pytanie pokaże miejsce na ponowne wgranie.

## Wklej od AI

W **Generuj z AI** (w edytorze) jest też krok wklejania (**2. Wklej odpowiedź**; **Wklej od AI** w **Inne sposoby dodania quizu** otwiera nowy quiz z tym krokiem) tekstu skopiowanego z czatu z AI: znajduje JSON, nawet gdy jest w bloku kodu Markdown albo otoczony komentarzem, a gdy quiz jest niepoprawny, wypisuje dokładne problemy. 
{{shot:ai-paste|Krok wklejania odpowiedzi}}

Zobacz [Quizy z AI](ai/index.md).

## Format

Format JSON opisuje strona [Format JSON quizu](ai/format.md).
