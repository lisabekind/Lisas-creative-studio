# Little Creative Studio

*The creative home of lisa.be.kind.* Ein autonomes Social-Media-Team in der Cloud, bedient vom iPhone.

Was das Studio selbst erledigt:
- Fotos und Videos sichten und verschlagworten
- Geschichten erkennen
- Ideen entwickeln und einplanen
- Reels und Carousels schneiden und gestalten
- Captions, Musik- und Zeitempfehlungen schreiben
- aus Feedback und Zahlen lernen

Lisa entscheidet nur: **Freigeben, Überarbeiten oder Verwerfen**.

## Kosten: 0 € zusätzlich

| Baustein | Dienst | Kosten |
|---|---|---|
| KI: Analyse, Ideen, Regie, Texte, Assistent | Geplante Aufgabe in **Claude Code** | im Claude-Pro-Abo enthalten |
| Rendering (ffmpeg, sharp) | läuft in derselben Claude-Code-Cloud-Sitzung | enthalten |
| Daten & Medien | **privates** GitHub-Repository | kostenlos |
| App (PWA fürs iPhone) | **GitHub Pages** aus dem öffentlichen Code-Repository | kostenlos |
| Push-Benachrichtigungen | Web Push (Apple/Browser) | kostenlos |
| Instagram-Insights (optional) | Instagram API, nur lesend | kostenlos |

Es gibt keinen Server, keine Claude-API und keine Cloud-Rechnung.
Die KI-Arbeit zählt zu Lisas normalem **Claude-Pro-Nutzungskontingent**. Die Obergrenzen pro Lauf (`ANALYZE_PER_RUN`, `PRODUCE_PER_RUN`) halten den Verbrauch gering.

## So funktioniert es

```
iPhone (Kurzbefehl / App „+“) ──► data-repo/inbox/
App-Aktionen (Freigeben …)     ──► data-repo/events/*.json
                                        │
Geplanter Claude-Code-Lauf (z. B. 3× täglich, ROUTINE.md)
  node src/cli.js tick  →  Import, Analyse, Stories, Radar, Plan, Produktion, Lernen
        └─ jede KI-Aufgabe wird zu work/requests/<id>/task.md
           Claude bearbeitet sie selbst (sieht die Bilder) → cli.js answer → nächster tick
  git push  →  data-repo/db/*.json, media/, posts/
                                        │
App (GitHub Pages) liest db/*.json und Medien direkt über die GitHub-API  ◄──┘
```

- **App ↔ Studio:** Die App ändert die Datenbank nie direkt. Sie legt kleine Ereignis-Dateien an, die der nächste Lauf übernimmt. Bis dahin zeigt die App die Änderung schon an. So gibt es keine Git-Konflikte.
- **KI ohne API:** `src/ai/claude.js` legt Aufträge ab, statt eine API aufzurufen. Jeder Auftrag hat einen stabilen Schlüssel, Rollenbeschreibung, Bilder und ein JSON-Schema. Antworten werden gegen das Schema geprüft (`src/ai/validate.js`).
- **Datenschutz:**
  - Medien mit erkennbarem Kind, private Inhalte und Screenshots werden automatisch gesperrt. Ein erkennbares Kind kann auch Lisa nicht freischalten.
  - Nichts wird veröffentlicht: Lisa postet selbst, nach ihrer Freigabe.
  - Der Zugangsschlüssel liegt nur auf Lisas Gerät und gilt nur für das Daten-Repository.
  - Daten und Medien liegen ausschließlich im privaten Repository. Öffentlich ist nur der App-Code.

## Einmalige Einrichtung (ca. 15 Minuten)

1. **Zwei Repositories** bei GitHub (kostenloses Konto):
   - `little-creative-studio`: **öffentlich**, dieser Code. Aktiviere unter Settings → Pages → Source **GitHub Actions**. Die App ist dann unter `https://<name>.github.io/little-creative-studio/` erreichbar.
   - `little-creative-studio-data`: **privat**, anfangs leer (nur README).
2. **Zugangsschlüssel für die App:**
   - GitHub → Settings → Developer settings → *Fine-grained tokens* → neu.
   - Repository access: **nur** `little-creative-studio-data`.
   - Permissions: **Contents: Read and write**.
   - Ablauf: z. B. 1 Jahr.
3. **App aufs iPhone:** Öffne die Pages-Adresse in Safari → Teilen → **Zum Home-Bildschirm**. Öffne die App von dort, trage Repository und Schlüssel ein und aktiviere unter Einstellungen die Benachrichtigungen.
4. **Studio-Lauf planen:** Lege auf claude.ai/code eine geplante Aufgabe an.
   - Repositories: **beide**.
   - Zeitplan: z. B. 7:00, 13:00 und 19:00.
   - Prompt: „Führe den Studio-Lauf aus, wie in little-creative-studio/ROUTINE.md beschrieben.“
   - Für das Daten-Repository Pushes auf `main` erlauben.
   - Netzwerk: Standard reicht. Für Push-Benachrichtigungen die Hosts `web.push.apple.com` (bzw. die Push-Dienste der Browser) erlauben, für Insights `graph.instagram.com`.
5. **Import vom iPhone:** siehe `docs/iphone-kurzbefehl.md`.
6. Optional: **Instagram-Insights**, siehe `docs/instagram.md`.

## Was man wissen sollte (Kompromisse der 0-€-Lösung)

- **Rhythmus statt Echtzeit:** Das Studio arbeitet bei jedem geplanten Lauf. Neue Medien, Überarbeitungen und Antworten des Assistenten kommen beim nächsten Lauf, nicht sofort.
- **Pro-Kontingent:** Die Läufe teilen sich das Kontingent mit Lisas eigener Claude-Nutzung. Die Obergrenzen pro Lauf sind bewusst niedrig. Was übrig bleibt, erledigt der nächste Lauf.
- **Dateigrößen:** Videos bis ca. 95 MB pro Datei, am besten in 1080p. Von Fotos behält das Studio eine hochwertige 2160-px-Fassung statt des Originals. Das hält das Repository klein (`KEEP_PHOTO_ORIGINALS=1` behält die Originale).
- **Speicher:** GitHub empfiehlt Repositories unter einigen GB. Bei sehr viel Videomaterial sollte man alte, verwendete Videos gelegentlich archivieren.
- **Posten:** Das Studio postet bewusst nicht selbst. In der App gibt es „Video sichern“ und „Caption kopieren“, danach postet Lisa in Instagram (mit Musik aus der Instagram-Bibliothek).

## Entwicklung

```bash
npm install
npm test                                  # Pipeline mit KI-Stub + Auftrags-Kreislauf über die CLI
node src/cli.js tick --new-run --data ./data
node src/cli.js tasks --data ./data       # offene KI-Aufträge
```

Aufbau:

| Pfad | Inhalt |
|---|---|
| `src/cli.js` | Kommandozeile für die geplante Aufgabe (`setup`, `tick`, `tasks`, `answer`, `status`) |
| `src/events.js` | Übernahme der App-Aktionen und des Inbox-Imports |
| `src/pipeline/` | Analyse, Stories, Radar, Kalender, Produktion, Lernen, Briefing |
| `src/render/` | Reel-Schnitt (ffmpeg) und Carousel-Layouts mit Fraunces/Manrope |
| `public/` | PWA. `store.js` liest das Daten-Repository, `sw.js` liefert private Medien aus |
