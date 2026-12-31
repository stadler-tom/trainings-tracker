# Trainings-Tracker einrichten

Schön, dass du den Tracker ausprobierst!
Mit dieser Anleitung richtest du dir deinen eigenen ein. Die App läuft auf iPhone und Android.
Plan etwa 15 Minuten ein. Du brauchst:
* einen PC mit Google-Konto
* dein Handy

Danach hast du:

- ein eigenes Google Sheet als Datenbank (deine Daten siehst nur du, ich auch nicht),
- die App auf dem Startbildschirm deines Handys,
- die Auswertung am PC als Lesezeichen.

Ich habe das System bewusst so designt, dass die App am Handy eigentlich nur zum Eintragen im Studio dient.
Die ganze Statistik und das Bauen und Ändern der Trainingspläne passieren am PC oder Laptop, wo man einfach einen besseren Überblick hat.
Das Google Sheet, das du dir anlegen wirst, ist hier die Datenbank und Verbindungsschicht. Hier wird alles getrackt, gespeichert und hinterlegt, also pass gut drauf auf.

Gut, jetzt zum Einrichten!

Die Schritte 1 bis 4 machst du am PC, Schritt 5 am Handy, für Schritt 6 brauchst du beides, und Schritt 7 ist wieder am PC. Deine Trainingstage legst du danach am PC an, siehe [Deinen Plan anlegen](#deinen-plan-anlegen).

---

## 1. Vorlage kopieren

1. Öffne die Vorlage über diesen Link: <https://docs.google.com/spreadsheets/d/1F4nseZO28sjcrHXs4sTEblvaoVbs5NMU7jBt1EHN4GY/copy>
2. Google fragt „Möchten Sie eine Kopie von **Trainings-Tracker** erstellen?“. Klick auf **Kopie erstellen**.
3. Die Kopie liegt jetzt in deinem Google Drive. Nenn sie, wie du willst, zum Beispiel „Mein Training“. Das machst du links oben. Aktuell steht da „Kopie von Trainings-Tracker“, klick drauf und benenne sie für dich passend um.

> Ab jetzt hast du dein eigenes Logbuch in Google Drive.

## 2. Einrichtung ausführen

1. Lade dein Sheet einmal neu (F5). Nach ein paar Sekunden steht oben in der Menüleiste **Trainings-Tracker** (dort, wo auch „Datei“, „Bearbeiten“, „Ansicht“ usw. stehen).
2. **Trainings-Tracker → 1. Einrichten** klicken.
3. Beim ersten Mal will Google Berechtigungen:
   1. **Weiter** bzw. **Berechtigungen prüfen** klicken und dein Google-Konto wählen.
   2. Jetzt kommt *„Google hat diese App nicht überprüft“*. Keine Sorge, das ist normal: Das Script stammt aus deiner eigenen Kopie. Klick auf **Weiter zu Unbenanntes Projekt (unsicher)**.
   3. Bei der Liste der Berechtigungen **Alle auswählen** ankreuzen, dann **Weiter**.
   4. Falls nach einer Minute noch nichts passiert: **Trainings-Tracker → 1. Einrichten** noch einmal klicken.
4. Im Sheet erscheint das Fenster **Einrichtung** mit „Fertig. Trainingstage: Training A...“. Dann hast du alles richtig gemacht. Mit **OK** schließen. „Training A“ ist ein Platzhalter-Tag aus der Vorlage, deinen eigenen Plan legst du nach der Einrichtung an.

## 3. Web-App bereitstellen

Das ist das einzige Formular, das du ausfüllen musst:

1. Oben in der Menüleiste: **Erweiterungen → Apps Script**. Der Script-Editor öffnet sich in einem neuen Tab.
   - Tipp: Steht ganz oben noch „Unbenanntes Projekt“, klick darauf und gib einen Namen wie `Trainings-Tracker`. Nötig ist das nicht, aber übersichtlicher.
2. Oben rechts **Bereitstellen → Neue Bereitstellung**.
3. Links neben „Typ auswählen“ aufs Zahnrad klicken und **Web-App** wählen.
4. Ausfüllen:
   - Beschreibung: zum Beispiel `Trainings-App`
   - Ausführen als: **Ich** (deine E-Mail-Adresse)
   - Zugriff: **Jeder**
5. **Bereitstellen** klicken. Fragt Google noch einmal nach Berechtigungen, bestätigst du wie in Schritt 2.
6. Google zeigt dir zwei Dinge: die **Bereitstellungs-ID** und darunter die **Web-App-URL**. Du brauchst die **URL**, also den Link, der mit `https://script.google.com/` anfängt und mit `/exec` aufhört, **nicht** die Bereitstellungs-ID. Bei der URL auf **Kopieren** klicken. Den Script-Editor kannst du dann schließen.

> „Zugriff: Jeder“ heißt nur, dass die App dein Script erreichen kann. Ohne deinen persönlichen Schlüssel rückt das Script keine Daten raus.

## 4. Vorbereitung für die Handyverbindung

Im Sheet in der Menüleiste: **Trainings-Tracker → 2. Handy verbinden**.
1. Google prüft jetzt die Web-App-Adresse. Findet es sie selbst, passt alles. Wenn nicht, fragt dich Google nach einer URL. Hier fügst du die **URL** ein, die du im letzten Schritt kopiert hast, und bestätigst mit **OK**. Das passiert, wenn überhaupt, nur beim ersten Mal.
2. Ein Fenster zeigt einen **QR-Code**.

> Das Fenster kannst du offen lassen. Du brauchst es im übernächsten Schritt.



## 5. App aufs Handy installieren

Die App kommt nicht aus dem App Store, du legst sie dir über den Browser als Symbol auf den Startbildschirm. Danach startet sie wie eine normale App, ohne Adressleiste.

**iPhone (Safari)**

1. Öffne die App in **Safari**: <https://stadler-tom.github.io/trainings-tracker/>
2. Unten auf **Teilen** tippen (Quadrat mit Pfeil nach oben).
3. **Zum Home-Bildschirm** wählen und auf **Hinzufügen** tippen.

**Android (Chrome)**

1. Öffne die App in **Chrome**: <https://stadler-tom.github.io/trainings-tracker/>
2. Oben rechts auf die **drei Punkte** tippen.
3. **App installieren** oder **Zum Startbildschirm hinzufügen** wählen, je nach Chrome-Version heißt es anders, und bestätigen.

Ab jetzt öffnest du die App nur noch über das neue Symbol auf dem Startbildschirm.

<img src="bilder/app-nicht-eingerichtet.png" alt="App vor der Einrichtung" width="260">

## 6. Handy verbinden

1. Am Handy die App über das Symbol auf dem Startbildschirm öffnen, auf **Jetzt einrichten** und dann auf **QR-Code scannen** tippen. Die Kamera beim ersten Mal erlauben.
2. Scanne den offenen QR-Code aus Schritt 4. Die App liest ihn ein, testet die Verbindung und meldet „Verbunden mit …“.
3. Auf **Speichern** tippen.
4. Schließ das Fenster mit dem QR-Code **noch nicht**, du brauchst es in Schritt 7.

> Wichtig: In der App scannen, nicht mit der normalen Kamera-App. Die App auf dem Startbildschirm hat ihren eigenen Speicher, getrennt von Safari oder Chrome.

Klappt das Scannen nicht, klappst du im Fenster am PC **Link statt QR-Code** auf, schickst dir den Link aufs Handy (zum Beispiel per Mail an dich selbst) und fügst ihn in der App unter **Einrichtungslink** ein, dann **Link übernehmen** und **Speichern**. Den Link in der App einfügen, nicht im Browser öffnen.

> Sorry, das ist umständlich …

## 7. Auswertung einrichten

Im QR-Code Fenster steht auch der Link zur **PC-Auswertung**. Öffne ihn am PC und **leg ihn als Lesezeichen an**, siehe [Auswertung](#auswertung).

> Im QR-Code und in beiden Links steckt dein Schlüssel. Also nicht weitergeben, nicht abfotografieren und nicht in Gruppen posten.
>
> Das Fenster kannst du jederzeit wieder über **Trainings-Tracker → 2. Handy verbinden** öffnen, zum Beispiel für ein neues Handy.

<img src="bilder/app-einstellungen.png" alt="Einstellungen mit QR-Code-Knopf" width="260">

<img src="bilder/app-start.png" alt="Startseite mit Trainingstagen" width="260">

**Fertig.** Viel Spaß beim Training!

---

## Deinen Plan anlegen

Die Vorlage bringt einen Trainingstag „Training A“ als Platzhalter mit, damit die Einrichtung durchläuft. Deine eigenen Tage legst du am bequemsten am PC in der Auswertung an (Link aus Schritt 7):

1. Seite **Plan** öffnen und oben rechts auf den **Stift** klicken.
2. **+ Neuer Trainingstag:** Name (wird der Reiter im Sheet), bis zu zwei Wochentage, dann über die Lupe deine Übungen hinzufügen. Sätze stellst du mit − und + ein, die Reihenfolge änderst du durch Ziehen der Zeile, einen Supersatz über das **⋯-Menü**. Zum Speichern **Tag anlegen** kurz gedrückt halten.
3. **Training A** über den Stift auf seiner Karte umbenennen und als ersten Tag nutzen, oder dort mit **Tag löschen** (gedrückt halten) entfernen.
4. Fehlt eine Übung: **Übungen verwalten → + Neue Übung**. Wochensätze je Muskelgruppe stellst du unter **Muskelgruppen verwalten** ein.

Die App sortiert die Tage nach Wochentag, Montag zuerst. Tage ohne Wochentag landen am Ende.

Du kannst einen Tag auch einfach in der App antippen und im Training über **Übung hinzufügen** füllen. Beim Speichern wird das dein Plan für diesen Tag.

<details>
<summary>Lieber direkt im Sheet?</summary>

Jeder Trainingstag ist ein eigenes Tabellenblatt. Wie der Reiter unten heißt, so heißt der Tag auch in der App.

1. Den Reiter **Training A** umbenennen (Rechtsklick auf den Reiter → **Umbenennen**), zum Beispiel in `Push` oder `Ganzkörper A`.
2. In **B2** den Wochentag wählen, an dem du diese Einheit trainierst. **B3** ist für einen optionalen zweiten Wochentag. Beides darf auch leer bleiben.
3. Ab Zeile 6 die Übungen aus der Liste wählen. Daneben steht, wie viele Sätze du machst (1 bis 5, Standard 4). Ein Haken in der Spalte **Supersatz** verbindet die Übung mit der nächsten.
4. Für jeden weiteren Tag: Rechtsklick auf einen Tages-Reiter → **Duplizieren**, dann die Kopie umbenennen und den Wochentag anpassen.

Mehr dazu im [Sheet-Handbuch](SHEET.md).

</details>

---

## So benutzt du die App

<img src="bilder/app-training.png" alt="Training erfassen" width="260">

### Zuerst: Wie willst du steigern?

Nach dem Verbinden fragt dich die App einmal, wie du steigern willst. Die Wahl gilt für alle Übungen und steht im Sheet unter **Einstellungen → Gewicht pro Satz**. Ändern kannst du sie jederzeit in der App unter **Einstellungen → Globale Einstellungen → Gewicht pro Satz (dynamische doppelte Progression)** oder in der Auswertung unter **Plan → Bearbeiten**.

- **Doppelte Progression** (Standard, Gewicht pro Satz: `nein`): Alle Sätze mit demselben Gewicht. Erreicht dein bester Satz das Wdh-Maximum und kein Satz liegt unter dem Minimum, geht das Gewicht hoch. Sonst bleibt es, und das Ziel ist eine Wiederholung mehr. Einfach und übersichtlich.
  - Beispiel: Letztes Mal 60 kg × 12 / 10 / 9 bei Ziel 8–12 → heute 62,5 kg für alle Sätze.
- **Dynamische doppelte Progression** (Gewicht pro Satz: `ja`): Jeder Satz hat sein eigenes Gewicht und steigert sich für sich. Nur der Satz, der das Wdh-Maximum schafft, wird schwerer. Holt mehr aus jedem Satz, braucht dafür etwas mehr Umbauen zwischen den Sätzen.
  - Beispiel: Letztes Mal 60 kg × 12 / 10 / 9 bei Ziel 8–12 → heute Satz 1 mit 62,5 kg, Satz 2 und 3 weiter mit 60 kg.

Bist du unsicher, nimm den Standard. Umstellen kannst du jederzeit, dein Verlauf bleibt erhalten.

### Im Training

- **Knopf lange drücken** zeigt oben eine kurze Erklärung, was er macht. Der Knopf selbst wird dabei nicht ausgelöst, ein Tipp irgendwo schließt die Erklärung wieder.
- **Trainingstag antippen.** Ist der Tag noch leer, wählst du unten über **Übung hinzufügen** deine Übungen aus. Das wird beim Speichern automatisch dein Plan für diesen Tag. Änderst du später im Training etwas (über das **⋯-Menü** einer Übung: entfernen, verschieben, Supersatz; oder unten hinzufügen), fragt die App beim Speichern, ob das **nur heute** gilt oder **dauerhaft** in den Plan übernommen wird. Satzzahlen änderst du nicht in der App, sondern in der Auswertung (Seite Plan) oder im Tag-Blatt. In einer Deload-Woche bleibt der Plan immer unverändert.
- **Knöpfe:** Hinter dem Namen stehen die Wochentage aus dem Sheet, z. B. „Push (Mo, Do)“. Der Tag für heute ist eingerahmt.
- **Kopf oben:** zeigt „Heute“ und ob Deload an ist. Antippen klappt Datum, **Deload**, Notiz zum Training und **Training verwerfen** auf. Ist **Deload** an, rechnet die App jede Übung herunter: halbe Sätze, 10 % weniger Gewicht und so viele Wiederholungen, dass etwa 45 % des Volumens vom letzten Training herauskommen. So bleibt genug Reserve. Aufwärmübungen bleiben, wie sie sind.
- **⋯ bei jeder Übung** öffnet das Menü: oben der e1RM-Verlauf, dann Gerätenotiz, Scheiben & Aufwärmen, + Satz / − Satz, Drop-Satz, Eingeschränkt, 1RM-Test, Supersatz, Reihenfolge und Entfernen. Ist Eingeschränkt oder 1RM-Test an, steht auf der Karte ein Chip, ✕ darauf schaltet es wieder aus.
- **zuletzt** zeigt Gewicht und Wiederholungen deiner letzten Einheit dieser Übung.
- **Ziel heute** sagt dir, welches Gewicht und wie viele Wiederholungen dran sind. Das Gewicht ist schon eingetragen, die grauen Zahlen in den Satzfeldern sind das Ziel.
- **Satz eintragen:** graues Feld antippen und die Zahl eingeben, oder **+ / −** benutzen (+ übernimmt das Ziel). Eingetragene Sätze werden grün. Einen grünen Satz antippen setzt ihn wieder auf grau, etwa wenn du versehentlich auf + gekommen bist. Korrigieren geht mit + / −. Ein graues Feld heißt: Satz nicht gemacht.
- **Liste:** Oben im Training schaltest du zwischen **Karten** und **Liste** um. Die Liste zeigt nur die Übungsnamen in ihrer Reihenfolge, dazu wie viele Sätze schon eingetragen sind. Mit ⠿ ziehst du eine Übung an eine andere Stelle, mit dem ⠿ neben „Supersatz“ den ganzen Supersatz. Ziehst du eine Übung aus einem Supersatz heraus, wird der Supersatz aufgelöst. Tippst du einen Namen an, springt die App in der Kartenansicht direkt zu dieser Übung. Ein Tag startet mit den Karten, in den Einstellungen unter „Darstellung“ kannst du stattdessen die Liste wählen. Wie beim Verschieben im ⋯-Menü fragt die App beim Speichern, ob die neue Reihenfolge nur heute gilt oder in den Plan übernommen wird.
- **Supersatz:** im ⋯-Menü **Mit nächster als Supersatz** wählen, dann bildet sie mit der nächsten einen Supersatz. Beide stehen in einem Rahmen, und der nächste Satz ist markiert: A1 → B1 → A2 → B2. Im Menü **Supersatz mit nächster lösen** trennt sie wieder.
- **Einen Satz mehr oder weniger:** im ⋯-Menü **+ Satz** oder **− Satz**. Das gilt nur für dieses Training, höchstens 5 Sätze. Am Plan ändert sich nichts. Machst du eine Übung regelmäßig mit weniger Sätzen, weist dich die Recap in der Auswertung darauf hin.
- **Beim Speichern** fragt die App nach, wenn noch Sätze offen sind (Aufwärm-Übungen ausgenommen): **Weiter trainieren** springt zum ersten offenen Satz, **Trotzdem speichern** speichert nur die eingetragenen.
- **Drop-Satz:** im ⋯-Menü **+ Drop-Satz** wählen. Das Gewicht ist 20 % leichter vorbelegt, du trägst die Wiederholungen ein. Bis zu 3 Drops, ✕ entfernt einen. Drops zählen beim Volumen, aber nicht für Ziel, Rekorde und Progression.
- **Gerätenotiz** (z. B. „Sitz 4“): im ⋯-Menü eintragen. Sie steht dann unter dem Namen der Übung und gilt für alle Trainingstage.
- **Scheiben & Aufwärmen** (im ⋯-Menü) zeichnet dir bei Stangen-Übungen, welche Scheiben auf jede Seite kommen, und schlägt bei Grundübungen Aufwärmsätze vor.
- **1RM-Test (Maximalversuch):** im ⋯-Menü einschalten und Gewicht eintragen. Der Versuch zählt mit 1 Wdh als getestetes 1RM und hat keinen Einfluss auf Ziel, Rekorde und Progression.
- **Rekord:** Schaffst du mit einem höheren Gewicht als je zuvor mindestens die Min-Wdh, gibt es das Rekordbild. Mehr Wiederholungen beim gleichen Gewicht zählen nicht als Rekord.
- **Eingeschränkt (Schmerzen, Abbruch):** im ⋯-Menü einschalten, wenn eine Übung nicht normal lief, gern mit Grund. Sie zählt dann nicht für Ziel, Rekorde und Progression, beim Volumen aber schon.
- **Training speichern** steht immer unten am Bildschirm, daneben siehst du, wie viele Übungen fertig sind (alle Sätze grün). Speichern drückst du am Ende. Jeden Tag kannst du pro Datum nur einmal speichern.
- Geht die App zwischendurch zu, sind beim nächsten Öffnen alle Eingaben noch da.

## Das Sheet

Alle Blätter und Spalten im Detail, dazu eine Schritt-für-Schritt-Anleitung für neue Übungen, findest du im [Sheet-Handbuch](SHEET.md). Hier die wichtigsten Punkte:

- **Tagesblätter:** ein Blatt pro Trainingstag, der Reitername ist der Tagesname. In A1 steht `Trainingstag`, das macht das Blatt zum Tagesblatt. In B2 und B3 stehen die Wochentage, ab Zeile 6 Übung, Sätze (1 bis 5) und der Haken für den Supersatz. Trainings speicherst du nur über die App.
  - **Umbenennen:** einfach nur den Reiter umbenennen. Beim nächsten Öffnen der App steht der neue Name überall, auch bei allen alten Einträgen im Log.
  - **Neuer Tag:** am einfachsten in der Auswertung (Plan → Stift → + Neuer Trainingstag). Im Sheet: Tagesblatt duplizieren und umbenennen. Oder ein leeres Blatt anlegen, in A1 `Trainingstag` schreiben und **Trainings-Tracker → 1. Einrichten** ausführen. **Tag entfernen:** Reiter löschen, die alten Einträge im Log bleiben erhalten.
  - Änderungen am Sheet sieht die App beim nächsten Öffnen. Läuft sie noch im Hintergrund, in der App-Übersicht nach oben wischen und neu öffnen.
- **Übungen:** dein Übungsstamm, am Anfang mit Beispielübungen. Neue Übung = neue Zeile mit neuer ID (z. B. `E28`). Übungen bitte nie löschen, sondern **Aktiv** auf `nein` setzen.
  - Den Namen einer Übung änderst du nur hier, Tagesblätter und App übernehmen ihn. Die **ID** nie ändern: Über sie hängen Verlauf und Tagesauswahl an der Übung.
  - **Gewichtssprung:** so weit springen die +/−-Knöpfe, z. B. 2,5 bei Kurzhanteln, 1,25 am Kabel, 5 an Maschinen.
  - **Stangengewicht kg:** schaltet den Scheibenrechner ein, z. B. 20 bei der Langhantel, 0 bei der Multipresse (nur Scheiben). Leer = kein Scheibenrechner.
- **Muskelgruppen:** jede Gruppe genau einmal, mit **Sätze/Woche Min** und **Max** als Ziel für die Seite Volumen. Im Blatt Übungen wählst du die Gruppe dann aus einer Liste.
  - **Umbenennen:** nur hier. Die Übungen ziehen automatisch nach. **Neue Gruppe:** neue Zeile, die (ausgeblendete) Spalte ID bleibt leer.
- **Log:** alle gespeicherten Sätze. Korrigieren kannst du direkt hier. Spalte **1RM-Test**: 1 = echter Maximalversuch. Spalte **Eingeschränkt**: Grund oder „ja“, leer = normal. Spalte **Drop**: 1, 2, 3 = Drop-Satz nach dem letzten Satz.
- **Einstellungen:** u. a. **Gewicht pro Satz** (ja/nein). Mit „ja“ hat jeder Satz in der App ein eigenes Gewichtsfeld, und das Ziel gilt pro Satz. Alle Werte kannst du auch in der App unter *Einstellungen → Globale Einstellungen* ändern.
- **Körper:** Gewicht und Bauchumfang trägst du in der App unter **Körper** ein, oder direkt hier im Sheet.

## Auswertung

Die App ist fürs Studio, die Auswertung ist für die Couch. Hier am PC siehst du, was dein Training wirklich bringt, und hier baust du auch deinen Plan. Kurz gesagt: Die App sammelt, die Auswertung zeigt dir, was daraus wird.

**Was dich erwartet:**

- **Dashboard:** dein Training auf einen Blick. Diese Woche und deine Serie, das nächste Training, Rekomposition (Kraft gegen Körpergewicht), Plantreue, Muskelgruppen im Ziel, Volumen je Trainingstag im Vergleich zu vor 6 Wochen und deine letzten Rekorde. Dazu ein Trainingskalender: Fahr mit der Maus über einen Tag, und du siehst das ganze Training wie im Verlauf der App. Viele Kacheln kannst du anklicken, dann landest du direkt auf der passenden Seite.
- **Trainingstage:** Wähl oben einen Tag aus, und du siehst alle seine Übungen samt e1RM-Verlauf und Volumen untereinander. Kein Hin- und Herklicken mehr.
- **Übung:** der komplette Verlauf einer Übung mit geglätteter Trendlinie, deinen Rekorden und deinen Wiederholungsrekorden (das schwerste Gewicht je Wiederholungszahl).
- **Recap:** die ehrliche Wochenbilanz. Oben steht, worauf du nächste Woche achten solltest. Darunter: eine Ampel aus Gewichtstrend und Kraft, Übungen im Stillstand, Muskelgruppen unter ihrem Wochensoll, eingeschränkte Übungen, deine relative Kraft (e1RM je kg Körpergewicht), das Fortschrittstempo jeder Übung, die Ermüdung innerhalb einer Einheit und auffällige Einträge wie Tippfehler.
- **Volumen:** Arbeitssätze je Muskelgruppe und Woche, gemessen an deinem Ziel.
- **Körper:** Gewicht und Bauchumfang im Verlauf.
- **Plan:** Hier baust du dein Training. Mit dem Stift oben rechts legst du Trainingstage an, sortierst Übungen per Drag and Drop, stellst Sätze und Supersätze ein, verwaltest Übungen und Muskelgruppen und wählst deine Progression. Die Suche verzeiht Tippfehler und kennt Kürzel wie KH und LH.

Dazu kommen ein paar Farbschemen, hell und dunkel. Und mit **Import** holst du deine alten Trainings aus der Strong-App rein, siehe [Daten aus Strong übernehmen](STRONG-IMPORT.md).

**Deine Daten sind sicher:** Die Auswertung liest fast nur. Schreiben tut sie ausschließlich beim Bearbeiten des Plans: in die Tag-Blätter, die Blätter Übungen und Muskelgruppen und bei der Progression in die Einstellungen. Dein Log rührt sie nicht an. Einzige Ausnahme: Benennst du einen Tag um, zieht sein Name im Log mit.

1. Im Sheet **Trainings-Tracker → 2. Handy verbinden** öffnen (siehe Schritt 4).
2. Unten auf **PC-Auswertung öffnen** klicken und die Seite im Browser als **Lesezeichen** anlegen.
3. Lesezeichen öffnen. Wenn du synchronisierte Lesezeichen nutzt (Chrome, Edge, Firefox), klappt es danach auf jedem PC ohne weiteren Schritt.

## Wenn etwas nicht klappt

| Meldung in der App | Lösung |
| --- | --- |
| Keine Verbindung zum Web-API | Netz prüfen. In der App muss die Adresse auf `/exec` enden. In der Bereitstellung muss „Zugriff: Jeder“ stehen. |
| Die Adresse endet auf /dev | Da hast du die Test-Adresse des Editors erwischt. Im Sheet **Trainings-Tracker → 2. Handy verbinden** öffnen und den QR-Code neu scannen. |
| Der Schlüssel ist falsch | Im Sheet **Trainings-Tracker → 2. Handy verbinden** öffnen und den QR-Code in der App neu scannen. |
| Kein Menü **Trainings-Tracker** im Sheet | Sheet neu laden und ein paar Sekunden warten. Ältere Kopien haben das Menü noch nicht: siehe [Ohne Menü (ältere Kopien)](#ohne-menü-ältere-kopien), oder das Script [aktualisieren](UPDATE.md). |
| Script im Sheet veraltet | Der Anleitung [Script aktualisieren](UPDATE.md) folgen. |
| Diesen Trainingstag gibt es im Sheet nicht mehr | Das Tagesblatt wurde gelöscht. In der App „Training verwerfen“ wählen und einen anderen Tag nehmen. Ein umbenannter Reiter löst diese Meldung nicht aus. |

**Trainings-Tracker → 1. Einrichten** kannst du jederzeit noch einmal ausführen. Es ergänzt nur, was fehlt, und ändert keine Daten.

### Ohne Menü (ältere Kopien)

<details>
<summary>Deine Kopie hat kein Menü <b>Trainings-Tracker</b>? Dann geht es so über den Script-Editor.</summary>

**Statt Schritt 2 (Einrichten):**

1. Im Sheet: **Erweiterungen → Apps Script**. Der Script-Editor öffnet sich in einem neuen Tab.
2. Links unter **Dateien** auf `Api.gs` klicken.
3. In der obersten Zeile, zwischen **Fehlerbehebung** und **Ausführungsprotokoll**, steht eine Funktion (meist `doPost`). Darauf klicken und **setupApi** auswählen.
4. Auf **Ausführen** klicken. Beim ersten Mal kommen die Berechtigungen wie in Schritt 2 beschrieben.
5. Unten im **Ausführungsprotokoll** erscheint eine Zeile wie `Setup done. Day sheets: …`.
6. Zurück zum Tab mit deinem Sheet wechseln. Dort steht das Fenster „Einrichtung. Fertig. Trainingstage: …“. Mit **OK** schließen.

**Statt Schritt 4 und 6 (Handy verbinden):**

1. Im Script-Editor wie oben `Api.gs` öffnen und oben die Funktion **showSetupLink** auswählen, dann **Ausführen**.
2. Zum Tab mit deinem Sheet wechseln. Im Fenster **Web-App-Adresse** die **URL** aus Schritt 3 einfügen (nicht die Bereitstellungs-ID) und **OK**.
3. Im Fenster **Einrichtungslink** stehen zwei Links. Den ersten (**App (Handy)**) schickst du dir aufs Handy, zum Beispiel per Mail an dich selbst oder in eine Notiz-App, die du am PC und am Handy öffnen kannst. In der App unter **Einstellungen → Einrichtungslink** einfügen, **Link übernehmen** und **Speichern**.
4. Den zweiten Link (**PC-Auswertung**) speicherst du am PC gleich als Lesezeichen, siehe [Auswertung](#auswertung).

Auch hier gilt: Beide Links enthalten deinen Schlüssel, also nicht weitergeben.

</details>

Hängst du trotzdem irgendwo fest, schreib mir einfach.
