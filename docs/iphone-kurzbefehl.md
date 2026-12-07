# iPhone → Studio: automatischer Import

Fotos und Videos landen im Ordner `inbox/` deines privaten Daten-Repositorys.
Beim nächsten Studio-Lauf werden sie importiert, analysiert und einsortiert.
Du benennst, verschlagwortest und sortierst nichts.

Du brauchst:
- dein Daten-Repository, z. B. `lisa/little-creative-studio-data`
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
      3. **Text**: `https://api.github.com/repos/<DEIN-NAME>/little-creative-studio-data/contents/inbox/` + **Aktuelles Datum** (Format `yyyyMMddHHmmss`) + `-` + **Name** des Wiederholungsobjekts + Dateiendung.
      4. **Inhalte von URL abrufen**:
         - URL: der Text aus Schritt 3
         - Methode: **PUT**
         - Header `Authorization`: `Bearer <dein Schlüssel>`
         - Header `Accept`: `application/vnd.github+json`
         - Hauptteil: **JSON**, mit den Feldern `message` (Text): `Upload` und `content` (Text): *Base64-codiert*
4. Fertig. Doppelt übertragene Dateien erkennt das Studio selbst und ignoriert sie.

## Variante B: Teilen-Menü

Gleicher Kurzbefehl, aber als normaler Kurzbefehl mit **„Im Share-Sheet anzeigen“** (Eingabe: Bilder und Medien).
Dann wählst du in Fotos die Bilder aus und tippst **Teilen → Ins Studio**.

## Variante C: In der App

Tippe oben rechts auf **+**.

## Hinweise

- **Größe:** Eine Datei kann bis ca. 95 MB groß sein. Für Reels reicht 1080p völlig.
- **Datenschutz:** Übertragen wird nur das Album „Studio“. Medien, auf denen ein Kind erkennbar ist, hält das Studio automatisch zurück.
- **Schlüssel:** Er öffnet nur dein Daten-Repository. Gib ihn nicht weiter. Wenn du ihn bei GitHub widerrufst, trage den neuen in Kurzbefehl und App ein.
