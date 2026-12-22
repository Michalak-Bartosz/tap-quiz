# Statistics and results export

After the last question the Host sees the **podium**, the full standings and the **quiz statistics**.

{{shot:podium|The final podium}}

## Quiz statistics

For every question you see the share of correct answers, the average answer time and how Players distributed across the answers. The summary at the top lists the hardest and the easiest questions, so you know what to revisit.

{{shot:stats|Quiz statistics per question}}

For Slider questions the answers are grouped into ranges; for Ordering questions the most common orders are listed; for Text questions you see which spellings were typed. On the buzzer only the Players who took the floor count, so nobody's accuracy or streak suffers from a question they left to others.

## Export the results

Under the statistics you can save the results:

- **Results (CSV, spreadsheet)** gives one row per Player and question, ready for Excel, Google Sheets or LibreOffice.
- **Full results (JSON)** contains everything TapQuiz recorded, for scripts and other tools.
- **Export this quiz** saves the quiz itself; see [Import and export](import-export.md).

Buzzer questions list every go at the floor (who, and what the judge ruled) in the JSON, and a "1 of 10" game adds the lives left per Player, also as a column in the CSV.

{{shot:export|The export buttons under the statistics}}

Results stay on the Host device. Nothing is uploaded, so export them before you press **End**.
