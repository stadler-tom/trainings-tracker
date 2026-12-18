# Sheet-Handbuch

Hier steht, wie du dein Tracker-Sheet sauber einstellst: welche Blätter es gibt, was jede Spalte bedeutet und wie du eine neue Übung anlegst. Die Einrichtung selbst steht in der [Einrichtungsanleitung](ANLEITUNG.md).

Das Sheet ist die einzige Quelle der Wahrheit: Übungen, Plan, Einstellungen und jedes gespeicherte Training stehen hier, die App liest und schreibt nur. Deshalb ist es als Tabelle gebaut. Am PC im Browser planst du deine Trainingstage und stellst Übungen, Wochensätze und Einstellungen in Ruhe und mit Überblick ein, das Handy brauchst du dann nur noch im Gym.

Drei Regeln vorweg, dann kann eigentlich nichts schiefgehen:

1. **Übungen nie von Hand löschen.** Setz sie auf **Aktiv: nein**. Sonst verlieren alte Einträge im Log ihre Übung. (Die Auswertung löscht nur Übungen ohne Einträge im Log.)
2. **IDs nie ändern.** Über die ID hängen Verlauf, Tag-Blätter und Auswertung an einer Übung. Namen darfst du jederzeit ändern.
3. **Trainings speicherst du nur über die App.** Im Sheet korrigierst du höchstens Tippfehler (siehe [Log](#log)).

**Bequemer am PC:** Ab Script 1.12.0 geht fast alles hier auch in der PC-Auswertung auf der Seite **Plan** (Stift oben rechts): Trainingstage anlegen und bearbeiten, Übungen anlegen und bearbeiten, Muskelgruppen mit Min und Max. Die Auswertung schreibt dabei genau in die Blätter, die hier beschrieben sind, und vergibt IDs selbst.

Änderungen am Sheet sieht die App beim nächsten Öffnen. Läuft sie noch im Hintergrund: in der App-Übersicht nach oben wischen und neu öffnen.

## Die Blätter auf einen Blick

| Blatt | Wofür | Bearbeitest du |
|---|---|---|
| [Übungen](#übungen) | Dein Übungsstamm mit allen Werten je Übung | ja, regelmäßig |
| [Tag-Blätter](#tag-blätter) | Ein Blatt pro Trainingstag: welche Übungen, wie viele Sätze | ja |
| [Muskelgruppen](#muskelgruppen) | Liste der Muskelgruppen mit Wochenziel | selten |
| [Einstellungen](#einstellungen) | Globale Werte, auch in der App änderbar | selten |
| [Log](#log) | Alle gespeicherten Sätze | nur für Korrekturen |
| [Körper](#körper) | Gewicht und Bauchumfang | meist über die App |
| Hilfe | Kurzerklärungen im Sheet | nein |
| _lists | Interne Auswahllisten (ausgeblendet) | nein |

## Übungen

Jede Zeile ist eine Übung.

| Spalte | Bedeutung | Werte | Beispiel |
|---|---|---|---|
| **ID** | Fester Schlüssel der Übung. Nie ändern, nie doppelt vergeben. | `E` + Nummer | `E28` |
| **Übung** | Der Name, so wie er in der App steht. Darfst du jederzeit ändern, Tag-Blätter und App ziehen nach. | Text | `Face Pulls (Kabel, Seil)` |
| **Muskelgruppe** | Für welchen Muskel die Sätze zählen (Wochensätze, Volumen, Recap). Auswahl aus dem Blatt Muskelgruppen. | Liste | `Schulter hinten` |
| **Typ** | Steuert, wie die Übung ausgewertet wird, siehe unten. | `Grundübung`, `Isolation`, `Aufwärmen` | `Isolation` |
| **Wdh-Min** | Untergrenze deines Wiederholungsbereichs. Fällt ein Satz darunter, wird nicht erhöht. | Zahl | `12` |
| **Wdh-Max** | Obergrenze. Schafft ein Satz sie, schlägt die App beim nächsten Mal mehr Gewicht vor. | Zahl | `20` |
| **Gewichtssprung (kg)** | So weit springen die +/−-Knöpfe, und um so viel erhöht die App. | Zahl, `0` = kein Vorschlag | `1,25` |
| **Gewichtsart** | Wie du das Gewicht einträgst, siehe unten. | `Gesamt`, `pro Hand`, `pro Seite`, `Zusatzgewicht` | `Gesamt` |
| **Aktiv** | `nein` blendet die Übung in der App aus, ihr Verlauf bleibt. | `ja`, `nein` | `ja` |
| **Gerätenotiz** | Merkzettel, z. B. Sitzhöhe. Auch in der App über das ⋯-Menü der Übung änderbar. | Text | `Sitz 4, Lehne 2` |
| **Stangengewicht kg** | Schaltet den Scheibenrechner ein, egal welcher Typ. | Zahl oder leer | `20` (Langhantel), `0` (Multipresse) |

**Typ, was er bewirkt:**
- **Grundübung:** Normale Progression. In der App schlägt „Scheiben & Aufwärmen“ Aufwärmsätze zum Arbeitsgewicht vor. In der Auswertung zählt sie bei der **relativen Kraft** (e1RM je kg Körpergewicht).
- **Isolation:** Normale Progression, sonst keine Besonderheiten.
- **Aufwärmen:** Kein Steigerungsziel. Zählt **nicht** bei Wochensätzen, Recap und Fortschritt. Für Übungen wie Außenrotation vor dem Drücken.

**Gewichtsart, was sie bewirkt:**
- **Gesamt**, **pro Hand**, **pro Seite:** reine Beschriftung, gerechnet wird mit der Zahl, die du einträgst. Wichtig ist nur, dass du bei einer Übung immer gleich zählst. Kurzhanteln z. B. immer pro Hand.
- **Zusatzgewicht:** für Klimmzüge, Dips und ähnliche Übungen. Du trägst nur das Zusatzgewicht ein (`0` = ohne). Für das e1RM rechnet die App dein Körpergewicht aus dem Blatt Körper dazu.

## Neue Übung anlegen

1. **Zeile anlegen:** im Blatt Übungen unten eine neue Zeile.
2. **ID vergeben:** die nächste freie Nummer, z. B. `E29`, wenn `E28` die höchste ist.
3. **Name, Muskelgruppe, Typ** eintragen. Muskelgruppe und Typ wählst du aus der Liste. Fehlt die Muskelgruppe, leg sie zuerst im Blatt Muskelgruppen an.
4. **Wiederholungsbereich wählen** (Faustregeln):

   | Übungsart | Bereich |
   |---|---|
   | Freie Grundübungen (Kniebeuge, Kreuzheben, Langhantel) | 5–10 |
   | Drücken und Rudern | 6–12 |
   | Isolation, Kabel, Maschinen | 10–25 |

   Der Bereich muss breit genug für einen Gewichtssprung sein. Nach einer Erhöhung solltest du noch mindestens **Wdh-Min − 2** Wiederholungen schaffen. Bei kleinen Gewichten ist ein Sprung prozentual groß: 1,25 kg auf 10 kg sind +12,5 %. Dort lieber breit, z. B. 12–20.
5. **Gewichtssprung** eintragen: das kleinste Gewicht, um das du am Gerät erhöhen kannst. Typisch sind 2,5 (Kurzhantel, Langhantel), 1,25 (Kabel) und 5 (Maschine).
6. **Gewichtsart** wählen, **Aktiv** auf `ja`. Bei Langhantel oder Multipresse das **Stangengewicht** eintragen, wenn du den Scheibenrechner willst.
7. **In den Plan aufnehmen:** im passenden Tag-Blatt in Spalte A auswählen. In Spalte B steht dann erst mal **4**, das ist der Standard. Trag dort deine Satzzahl ein. Oder im Training in der App über „Übung hinzufügen“, dann fragt die App beim Speichern, ob die Übung dauerhaft in den Plan soll.

## Tag-Blätter

Ein Blatt pro Trainingstag. Der **Reitername ist der Name des Trainingstags**. Ein Blatt wird zum Tag-Blatt, weil in A1 `Trainingstag` steht.

| Zelle / Spalte | Bedeutung | Werte |
|---|---|---|
| **B2** | Wochentag. Die App sortiert die Tage danach und markiert den Tag, der heute dran ist. | Montag … Sonntag |
| **B3** | Zweiter Wochentag (optional), wenn du den Tag zweimal pro Woche machst. | Montag … Sonntag oder leer |
| **A ab Zeile 6** | Übung, Auswahl aus dem Blatt Übungen. Reihenfolge = Reihenfolge in der App. | Liste |
| **B ab Zeile 6** | Sätze. Daraus rechnet der Recap dein Wochensoll. Leer oder ungültig wird automatisch zu **4**. | 1–5 |
| **C ab Zeile 6** | Supersatz: Haken = diese Übung wird abwechselnd mit der **nächsten** gemacht. | Haken |
| **D** (ausgeblendet) | ID der Übung. Wird automatisch gesetzt, nicht anfassen. | – |

- **Umbenennen:** nur den Reiter umbenennen. Die App und alle alten Einträge im Log übernehmen den neuen Namen.
- **Neuer Tag:** ein Tag-Blatt duplizieren und umbenennen. Oder ein leeres Blatt anlegen, `Trainingstag` in A1 schreiben und im Menü **Trainings-Tracker → 1. Einrichten** ausführen. Einen leeren Tag kannst du auch in der App befüllen, die Übungen werden beim Speichern übernommen.
- **Tag entfernen:** Reiter löschen. Die alten Einträge im Log bleiben.
- **Übungen tauschen:** immer über die Auswahl in Spalte A, nicht durch Kopieren oder Einfügen von Zeilen. Sonst passt die versteckte ID in Spalte D nicht mehr zum Namen.
- **Satzzahlen** änderst du nur hier, die App übernimmt sie nie. Übernimmst du in der App eine neue Übung dauerhaft, bekommt sie hier ebenfalls 4 Sätze. Prüf die Zahl danach kurz.

## Muskelgruppen

| Spalte | Bedeutung | Beispiel |
|---|---|---|
| **Muskelgruppe** | Name, jede Gruppe genau einmal. Umbenennen nur hier, die Übungen ziehen nach. | `Trizeps` |
| **Sätze/Woche Min** | Untergrenze des grünen Bereichs auf der Volumen-Seite. | `4` |
| **Sätze/Woche Max** | Obergrenze des grünen Bereichs. | `12` |
| **ID** (ausgeblendet) | Wird automatisch vergeben. Bei einer neuen Gruppe leer lassen. | – |

Der grüne Bereich ist eine Orientierung, kein Soll. Am besten liegt dein Plan **in der Mitte**, nicht an der Untergrenze. Sonst sieht ein voller Plan aus wie das Minimum. Muskeln, die viel indirekt mittrainiert werden (Trizeps, hintere Schulter, Beinbeuger), dürfen eine niedrigere Untergrenze haben.

Das **Wochensoll im Recap** kommt übrigens nicht von hier, sondern aus den Satzzahlen deiner Tag-Blätter.

## Einstellungen

Jede Zeile ist ein Wert. Alle Werte kannst du auch in der App unter *Einstellungen → Globale Einstellungen* ändern.

| Einstellung | Bedeutung | Werte |
|---|---|---|
| **Deload spätestens nach (Wochen)** | Nach so vielen Wochen ohne Deload zeigt die App „Deload-Woche fällig“. Sinkt die Leistung vorher bei mehreren Übungen, meldet sie sich früher. | 1–52, üblich 8 |
| **Ziel Körpergewicht pro Woche (kg)** | Wohin sich dein Gewicht bewegen soll. Die Auswertung vergleicht den Wochenschnitt mit dem von vor 2 Wochen. | negativ = abnehmen, z. B. `-0,5` |
| **Gewicht pro Satz** | `ja` = jeder Satz hat in der App ein eigenes Gewichtsfeld und steigert sich für sich. | `ja`, `nein` |

## Log

Hier landet jeder gespeicherte Satz, eine Zeile pro Satz. **Die App schreibt nur dazu, sie löscht oder ändert nie etwas.**

| Spalte | Bedeutung |
|---|---|
| **Datum**, **Tag** | Wann und welcher Trainingstag |
| **Übungs-ID**, **Übung**, **Muskelgruppe** | Die Übung zum Zeitpunkt des Trainings; ausgewertet wird über die ID |
| **Satz** | Nummer des Satzes (bei Drops: der letzte Satz) |
| **kg**, **Wdh** | Gewicht und Wiederholungen |
| **Versagen** | Alte Einträge; die App fragt das nicht mehr ab |
| **Deload** | Training war in einer Deload-Woche |
| **Gespeichert am** | Zeitpunkt des Speicherns |
| **Notiz** | Notiz zum Training |
| **1RM-Test** | `1` = echter Maximalversuch, zählt nicht für die Progression |
| **Eingeschränkt** | Grund oder `ja` = Schmerzen, Abbruch oder falsche Technik. Zählt nicht für Ziel, Rekorde und Progression, aber zum Volumen |
| **Drop** | `1`, `2`, `3` = Drop-Satz nach dem letzten Satz |

**Was du hier von Hand ändern darfst:**
- **Tippfehler korrigieren:** falsches Gewicht oder falsche Wiederholungen.
- **Einheiten nachträglich markieren:** in **Eingeschränkt** einen Grund eintragen, z. B. `Technik: Drücken statt Fly`. Dann zählt die Einheit nicht mehr für Rekorde und Progression, bleibt aber sichtbar. Das ist meist besser als Löschen. Markiere alle Zeilen der Einheit, nicht nur Satz 1.

**Besser nicht:**
- **Übungs-ID oder Tag ändern**, außer du willst eine Einheit bewusst einer anderen Übung zuordnen.
- **Zeilen löschen.** Wenn es sein muss, dann alle Zeilen der Einheit.

Auffällige Einträge wie Tippfehler oder große Sprünge zeigt dir übrigens die Auswertung im Recap unter **„Auffällige Einträge“**.

## Körper

| Spalte | Bedeutung | Werte |
|---|---|---|
| **A** Datum | Tag der Messung | Datum |
| **B** Gewicht | morgens nüchtern, nach der Toilette | 30–250 kg |
| **C** Bauchumfang | auf Nabelhöhe, entspannt ausgeatmet | 40–250 cm |

Am einfachsten trägst du die Werte in der App unter **Körper** ein. Für einen aussagekräftigen Wochenschnitt solltest du dich mindestens 3–4× pro Woche wiegen.
