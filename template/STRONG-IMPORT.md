# Daten aus Strong übernehmen

Du hast bisher mit **Strong** trainiert und willst deinen Verlauf mitnehmen? Das geht mit der Seite **Import**. Am Ende stehen alle deine bisherigen Strong-Trainings in deinem Tracker. Die App zeigt dir dann sofort „Zuletzt“, „Ziel heute“ und deine Rekorde, und in der PC-Auswertung siehst du den kompletten Verlauf.

Dauer: etwa 10 Minuten, alles am PC.

Du brauchst:
- deinen fertig eingerichteten Tracker, siehe [Anleitung](ANLEITUNG.md). Das Script im Sheet muss mindestens Version **1.13.0** haben. Ist es älter, sagt dir die Import-Seite das, dann hilft dir [Script aktualisieren](UPDATE.md).
- deinen **Strong-Export** als CSV-Datei.

---

## 1. Strong-Daten exportieren

In den Einstellungen der Strong-App die Funktion zum **Exportieren der Daten** wählen. Dabei entsteht eine CSV-Datei mit allen Trainings. Schick sie dir auf den PC.

---

## 2. Sicherung anlegen

Im Sheet: **Datei → Kopie erstellen**. Ins Log kommen Einträge nur rein, löschen kann man dort nichts per Knopf. Geht etwas schief, kannst du so einfach zur Kopie zurück.

---

## 3. Import-Seite öffnen

1. Öffne <https://stadler-tom.github.io/trainings-tracker/import/>.
2. Hast du die PC-Auswertung in diesem Browser schon verbunden, geht es direkt los. Sonst fragt die Seite nach dem Link für die PC-Auswertung. Den findest du im Sheet unter **Trainings-Tracker → 2. Handy verbinden → PC-Auswertung öffnen**.

---

## 4. Datei wählen und Vorschau prüfen

1. Die CSV-Datei auf das Feld **CSV-Datei wählen** ziehen oder draufklicken. Die Datei bleibt in deinem Browser, sie wird nirgends hochgeladen.
2. Die Seite vergleicht die Datei mit deinem Sheet und zeigt dir:
   - **Neue Trainings** und **Neue Sätze:** das, was übernommen wird.
   - **Schon im Sheet:** Tage, an denen in deinem Log schon ein Training steht. Die lässt der Import aus, dein Sheet gilt.
   - **Ausgelassen:** Sätze, die nicht mitkommen. Fahr mit der Maus drüber, dann siehst du, was genau.
   - **Übungen:** welche Strong-Übung zu welcher Tracker-Übung wird.

Was nicht mitkommt:
- Aufwärmsätze (in Strong mit „W“ markiert) und Drop-Sätze („D“). Die würden sonst als normale Sätze zählen und die Gewichtssteigerung ausbremsen.
- Cardio- und Zeitübungen ohne Wiederholungen (Laufen, Radfahren, Plank …).
- Assistierte Übungen, z. B. assistierte Klimmzüge. Da steht in Strong das Unterstützungsgewicht, im Tracker wäre das genau falsch herum.
- Offensichtliche Tippfehler, z. B. ein paar tausend Wiederholungen.

**Zu den Übungen:** Die bekannten Strong-Übungen kenne ich und ordne sie automatisch einer deutschen Tracker-Übung zu, z. B. „Squat (Barbell)“ → „Kniebeuge (Langhantel)“. Gibt es die Übung in deinem Sheet schon, landen die Sätze dort. Sonst legt der Import sie neu an. Übungen mit eigenem Namen aus Strong bleiben, wie sie heißen.

Passt eine Zuordnung nicht, importier noch nicht und sag mir Bescheid. Dann ergänze ich die Zuordnung.

---

## 5. Importieren

Unten auf **Trainings importieren** klicken und **gedrückt halten**, bis der Knopf voll ist. Nach ein paar Sekunden steht da, wie viele Trainings und Sätze übernommen wurden.

In der Spalte **Tag** steht bei allen importierten Trainings „Strong-Import“, in der Spalte **Notiz** „Import Strong“. Ein Tagesblatt mit diesem Namen brauchst du nicht.

Importierst du dieselbe Datei aus Versehen noch einmal, passiert nichts. Alle Tage stehen dann ja schon im Sheet.

**Lieber von Hand einfügen?** Mit **Als CSV exportieren** bekommst du dieselben Zeilen als Dateien: `Uebungen-Import.csv` (nur wenn neue Übungen dabei sind) und `Log-Import.csv`. Zuerst die Übungen unten ins Blatt **Übungen** einfügen, dann die Log-Zeilen unten ins Blatt **Log**. Danach **Trainings-Tracker → 1. Einrichten** ausführen, damit die neuen Übungen in den Auswahllisten landen.

---

## 6. Übungen nacharbeiten

In der PC-Auswertung unter **Plan → Bearbeiten → Übungen verwalten** oder direkt im Blatt **Übungen**:

- **Muskelgruppe ergänzen:** Übungen mit eigenem Namen aus Strong haben noch keine Muskelgruppe. In der Vorschau stand bei ihnen „keine“. Ohne Muskelgruppe zählen sie nicht im Volumen der Auswertung.
- **Aktiv:** Übungen, die du in den letzten 90 Tagen gemacht hast, sind aktiv, ältere nicht. Ihr Verlauf bleibt erhalten, sie tauchen nur nicht in den Auswahllisten auf.
- **Wdh-Min, Wdh-Max und Gewichtssprung** sind Startwerte. Pass sie an deine Übungen an, denn danach richten sich „Ziel heute“ und die Rekorde.
- **Namen** kannst du jederzeit ändern. App, Auswertung und Tagesblätter übernehmen den neuen Namen, der Verlauf bleibt erhalten.

Danach legst du deine Trainingstage an, wie in [Deinen Plan anlegen](ANLEITUNG.md#deinen-plan-anlegen) beschrieben, am bequemsten in der PC-Auswertung unter **Plan**.

---

## Wenn etwas nicht klappt

- **„Das ist kein Strong-Export“:** Die Datei ist nicht die CSV aus Strong. Bitte die Datei nicht vorher in Excel öffnen und neu speichern.
- **„Script-Update nötig“:** Dein Script ist älter als 1.13.0. Mit [Script aktualisieren](UPDATE.md) dauert das etwa 5 Minuten.
- **Eine Übung ist falsch zugeordnet:** Im Log bei den betroffenen Zeilen die Übungs-ID (Spalte C) von Hand ändern. Sag mir Bescheid, dann korrigiere ich die Zuordnung für alle.

Kommst du nicht weiter, meld dich einfach bei mir.
