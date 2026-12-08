# iPhone → Studio: automatischer Import

Fotos und Videos landen im Ordner `inbox/` deines privaten Daten-Repositorys.
Beim nächsten Studio-Lauf werden sie importiert, analysiert und einsortiert.
Du benennst, verschlagwortest und sortierst nichts.

Du brauchst:
- dein Daten-Repository, `lisabekind/Lisas-Creative-studio-data`
- deinen GitHub-Zugangsschlüssel, denselben wie in der App (Einstellungen → „Upload-Adresse & Schlüssel kopieren“)

## Variante A: Automatisch jeden Abend (empfohlen)

1. Lege in **Fotos** ein Album **„Studio“** an. Nur was dort liegt, wird übertragen.
2. Öffne **Kurzbefehle** → **Automation** → **+** → **Tageszeit**, z. B. 21:00, täglich, **Sofort ausführen**.
3. Füge diese Aktionen hinzu:
   1. **Fotos suchen**
      - Filter: *Album ist Studio* und *Hinzugefügt ist in den letzten 2 Tagen*.
   2. **Wiederholen mit jedem** (Eingabe: Fotos). Darin:
      1. Nur Fotos: **Bild konvertieren** → JPEG, Qualität 0.9, *Metadaten beibehalten* an.
         Videos lässt du unverändert. Bei Videos über ca. 90 MB stelle vorher in den Kamera-Einstellungen 1080p ein.
      2. **Base64-Codierung**: Eingabe ist das Wiederholungsobjekt, *Zeilenumbrüche: Keine*.
      3. **Text**: `https://api.github.com/repos/lisabekind/Lisas-Creative-studio-data/contents/inbox/` + **Aktuelles Datum** (Format `yyyyMMddHHmmss`) + `-` + **Name** des Wiederholungsobjekts + Dateiendung.
      4. **Inhalte von URL abrufen**:
         - URL: der Text aus Schritt 3
         - Methode: **PUT**
         - Header `Authorization`: `Bearer <dein Schlüssel>`
         - Header `Accept`: `application/vnd.github+json`
         - Hauptteil: **JSON**, mit den Feldern `message` (Text): `Upload` und `content` (Text): *Base64-codiert*
4. Fertig. Doppelt übertragene Dateien erkennt das Studio selbst und ignoriert sie.

## Variante B: Teilen → „Ins Studio“ (mit Notiz und Bestätigung)

Vorbereitung: In der App unter **Mehr → Einstellungen → Medienimport** gibt es **„Upload-Adresse & Schlüssel kopieren“**. Damit kopierst du URL und Header, statt sie abzutippen.

1. **Kurzbefehle** → **+**. Nenne den Kurzbefehl oben **„Ins Studio“**.
2. Öffne die Details (ⓘ oder ⌄ neben dem Namen) und schalte **„Im Share-Sheet anzeigen“** ein.
   Im ersten Block „Empfängt … von Share-Sheet“ wählst du nur **Bilder** und **Medien**.
3. **Nach Eingabe fragen**
   - Frage: `Was sollte dein Team wissen? (optional)`
   - Typ: Text
   - Danach **Variable festlegen**: `Notiz`.
   - Zum Diktieren tippst du später auf das Mikrofon der Tastatur.
4. **Datum formatieren**
   - Datum: *Aktuelles Datum*
   - Format: *Eigenes*, `yyyyMMddHHmmss`
   - Danach **Variable festlegen**: `Stempel`.
5. **Wiederholen mit jedem Objekt** in *Kurzbefehl-Eingabe*. Darin:
   1. **Text**: `Stempel` + `-` + *Wiederholungsobjekt › Name* + `.` + *Wiederholungsobjekt › Dateierweiterung*.
      Tippe dazu auf die Variable, wähle als Typ **Datei** und dann die Eigenschaft.
      Danach **Variable festlegen**: `Dateiname`.
   2. **Base64-Codierung**
      - Eingabe: *Wiederholungsobjekt*
      - Zeilenumbrüche: *Keine*
      - HEIC und MOV bleiben unverändert, das Studio kann beides.
   3. **Inhalte von URL abrufen**
      - URL: `https://api.github.com/repos/lisabekind/Lisas-Creative-studio-data/contents/inbox/` + `Dateiname`
      - Methode: **PUT**
      - Header `Authorization`: `Bearer <dein Schlüssel>`
      - Header `Accept`: `application/vnd.github+json`
      - Hauptteil: **JSON**, mit `message` (Text) = `Upload` und `content` (Text) = *Base64-codiert*
   4. **Wenn** *Inhalte von URL* **enthält** `sha`
      - dann: **Zur Variablen hinzufügen** → `Dateiname` zu `Hochgeladen`
      - **Sonst**: **Warnung anzeigen** `Upload fehlgeschlagen:` + *Inhalte von URL*
6. Nach „Wiederholen beenden“:
   - **Wenn** `Notiz` **hat beliebigen Wert**:
     1. **Text kombinieren**: `Hochgeladen`, Trennzeichen *Neue Zeilen*.
     2. **Wörterbuch** mit `files` (Text) = *Kombinierter Text* und `text` (Text) = `Notiz`.
     3. **Base64-Codierung** des Wörterbuchs, Zeilenumbrüche *Keine*.
     4. **Inhalte von URL abrufen**:
        - URL: wie oben, aber am Ende `Stempel` + `-ctx-notiz.context.json`
        - Methode, Header und JSON wie oben, mit `message` = `Notiz`
     5. **Ende Wenn**.
7. **Anzahl** von Objekten in `Hochgeladen`.
   Dann **Mitteilung anzeigen**: `✓ ` + *Anzahl* + ` Dateien sind im Studio angekommen`.

Benutzen: Wähle in **Fotos** die Bilder aus und tippe **Teilen → Ins Studio**. Ergänze bei Bedarf die Notiz und warte auf die Mitteilung „✓ … angekommen“.
In der App siehst du danach auf „Heute“ die Karte „N Dateien angekommen“.

## Variante C: In der App

Tippe oben rechts auf **+**.

## Hinweise

- **Größe:** Eine Datei kann bis ca. 95 MB groß sein. Für Reels reicht 1080p völlig.
- **Datenschutz:** Übertragen wird nur das Album „Studio“. Medien, auf denen ein Kind erkennbar ist, hält das Studio automatisch zurück.
- **Schlüssel:** Er öffnet nur dein Daten-Repository. Gib ihn nicht weiter. Wenn du ihn bei GitHub widerrufst, trage den neuen in Kurzbefehl und App ein.
