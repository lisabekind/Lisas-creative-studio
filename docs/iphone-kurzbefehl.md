# Medienimport vom iPhone

iOS erlaubt Web-Apps keinen Hintergrundzugriff auf die Fotomediathek. Der zuverlässigste
automatische Weg ist eine **Kurzbefehle-Automation**. Sie läuft täglich ohne Rückfrage
(iOS 17+: „Sofort ausführen“) und lädt nur das hoch, was du freigegeben hast.

**Freigabe-Prinzip:** Nur das Album **„Studio“** wird importiert. Was dort landet, darf das Studio
verwenden. Private Aufnahmen bleiben, wo sie sind.

## 1. Album anlegen
Fotos → Alben → **+** → Neues Album → `Studio`.
Tipp: Im Teilen-Menü einer Aufnahme „Zum Album hinzufügen“ → Studio. Mehrfachauswahl geht auch.

## 2. Automation (täglich, automatisch)
Kurzbefehle → **Automation** → **Neue Automation** → **Tageszeit** → z. B. 21:00, täglich →
**Sofort ausführen** (Benachrichtigung aus) → **Neuer leerer Kurzbefehl**:

1. **Fotos suchen**
   - Filter: *Album* ist *Studio*
   - Filter: *Hinzugefügt* ist *in den letzten 2 Tagen*. Die Überlappung ist gewollt, Duplikate erkennt der Server.
2. **Wiederholen mit jedem** Objekt in *Fotos*
   1. **Wenn** *Wiederholungsobjekt* · *Medientyp* · *ist* · *Bild*
      - **Bild konvertieren** → JPEG, Qualität hoch, *Metadaten beibehalten* an
      - **Inhalte von URL abrufen** (siehe unten) mit *Konvertiertes Bild*
   2. **Sonst**
      - **Inhalte von URL abrufen** (siehe unten) mit *Wiederholungsobjekt* (Videos gehen unverändert hoch)
   3. **Ende Wenn**

**Inhalte von URL abrufen**:
- URL: `https://<deine-studio-adresse>/api/upload`
- Methode: **POST**
- Header: `Authorization` = `Bearer <Upload-Token>`
  (Adresse und Token: App → Mehr → Einstellungen → „Upload-Adresse & Token anzeigen“)
- Hauptteil der Anfrage: **Formular**, Feld vom Typ *Datei*, Schlüssel `file`, Wert = das Foto/Video

## 3. Teilen-Kurzbefehl (sofort, aus jeder App)
Neuer Kurzbefehl „An Studio senden“ → Einstellungen (i) → **Im Teilen-Menü anzeigen**, Typen: Bilder, Medien.
Inhalt wie oben, nur mit *Kurzbefehleingabe* statt *Fotos suchen*.

## Alternativen
- In der App oben rechts auf **+** tippen und Fotos und Videos auswählen. Mehrfachauswahl ist möglich, große Videos gehen auch.
- Ältere Aufnahmen (z. B. Weihnachten in Salzburg) einfach nachträglich ins Album „Studio“ legen.
  Für den ersten Import großer Mengen: den Kurzbefehl einmal manuell mit Filter *in den letzten 3 Jahren* starten.

## Was du nicht tun musst
Nichts benennen, verschlagworten, sortieren oder auswählen. Das Studio erkennt Datum, Ort,
zusammengehörige Aufnahmen, Themen, Qualität und schützt automatisch Aufnahmen mit
erkennbarem Kind oder privaten Inhalten.
