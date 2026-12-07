# Little Creative Studio

*The creative home of lisa.be.kind.* Eine cloudbasierte, mobile Creative-Studio-App, die als
eigenständig arbeitendes Social-Media-Team funktioniert. Lisa fotografiert und filmt mit dem iPhone.
Das Studio sichtet, gruppiert, entwickelt Ideen, plant, produziert Reels und Carousels, informiert
per Push, lernt aus Feedback und Performance.

## Was automatisch passiert

Alle 15 Minuten (7–23 Uhr) läuft der Studio-Loop in der Cloud. Kein Mac und kein eingeschaltetes Gerät nötig.

| Schritt | Was das Studio tut |
|---|---|
| 1. Material erkennen | Upload per Kurzbefehl-Automation (Album „Studio“), Teilen-Menü oder App; Duplikaterkennung per SHA-256 |
| 2. Visuell analysieren | Vorschaubilder, EXIF-Datum/GPS, bei Videos Kontaktbogen aus 6 Frames → Claude beschreibt, verschlagwortet, bewertet Qualität und Potenzial, findet starke Video-Momente und den Bildschwerpunkt fürs Cropping |
| 3. Gruppieren | Zeit + Ort → „Stories“, von der KI benannt (z. B. „Weihnachtsmarkt Westerstede“) |
| 4. Potenziale finden | Content Radar: Idee, Hook, Format, Begründung, Zielgruppe, Mehrwert, Reichweitenpotenzial, Zeitpunkt. Berücksichtigt neues **und** älteres, ungenutztes Material, saisonale Anlässe und Fokus-Themen |
| 5./6. Entscheiden & planen | Stärkste Ideen werden im Rhythmus (Standard 3/Woche) eingeplant, Säulen werden abgewechselt |
| 7. Produzieren | KI-Regie (Dramaturgie, Schnitte, Motion, Typo, Caption, Musik, Timing) → Rendering mit ffmpeg/sharp in Markentypografie |
| 8. Informieren | Web-Push aufs iPhone: „Neuer Beitrag fertig“ |
| 9. Feedback verarbeiten | Freigeben / Überarbeiten (Freitext) / Verwerfen → Überarbeitung als neue Version; Learnings |
| 10. Lernen | Täglich: Instagram-Insights + Feedback → Learnings, die in alle Prompts einfließen |

Veröffentlicht wird **nie** ohne ausdrückliche Freigabe und einzelne Bestätigung mit Zeitpunkt.

## App-Bereiche
Heute · Content Radar · Studio (In the making / Ready to post / Approved) · Kalender · Content Library ·
Insights · Little Ideas (Text + Sprachnotizen) · Creative Assistant (Chat mit Werkzeugzugriff auf alle Studio-Daten) · Einstellungen.

## Architektur

```
iPhone (PWA, Home-Bildschirm)  ─┐                ┌─ Cloud Scheduler (alle 15 Min) ─┐
Kurzbefehl-Automation (Upload) ─┼─ HTTPS ─▶ Cloud Run (1 Container, scale-to-zero) ◀┘
                                │            ├─ Express-API + PWA
                                │            ├─ Pipeline: ingest → analyse → stories → radar → plan → produce → publish → learn
                                │            ├─ ffmpeg + sharp + Fraunces/Manrope (Rendering)
                                │            └─ Claude API (Vision, Strategie, Regie, Assistant) mit harter Budgetgrenze
                                └─ Web Push ◀─┘
Cloud Storage (privat): Originale, Derivate, Renderings, Datenbank (JSON-Collections)
Secret Manager: Passwort, API-Key, Tokens, VAPID-Keys · Instagram-Token zusätzlich AES-256-GCM-verschlüsselt
```

Bewusst einfach: ein Container, kein Datenbankserver, keine Warteschlange, kein Build-Schritt fürs Frontend.
Der Zustand liegt als JSON in Cloud Storage. Cloud Run läuft mit `max-instances=1`, daher gibt es keine Konflikte.

## Kosten (geschätzt, pro Monat)
- **Google Cloud**: Cloud Run im Free Tier für Ticks; Rendering ca. 1–3 Min. CPU pro Beitrag; Storage ca. 0,02 €/GB.
  Realistisch **0–3 €**.
- **KI (Claude API)**: harte Obergrenze, Standard **20 €/Monat**, in der App einstellbar. Ist das Budget erreicht,
  pausieren alle KI-Schritte, Import und Veröffentlichung laufen weiter. Verbrauch je Zweck unter Insights.
  - Modelle per Umgebungsvariable: `MODEL_STRATEGY`, `MODEL_ANALYSIS` (Standard beide `claude-opus-5-5`).
    Wer Kosten senken will, setzt `MODEL_ANALYSIS=claude-haiku-5-5` für die Massen-Bildanalyse.

## Einrichtung (einmalig, ca. 20 Minuten)
1. Google-Cloud-Projekt mit Abrechnung anlegen (console.cloud.google.com).
2. Anthropic API Key erstellen (console.anthropic.com → API Keys) und dort ein Ausgabenlimit setzen.
3. Repository in **Cloud Shell** öffnen und `bash deploy/setup-gcp.sh` ausführen. Das Skript fragt nach Passwort und API Key.
   Es legt Bucket, Secrets, Service-Account, Cloud-Run-Dienst und Scheduler an.
4. Die ausgegebene Adresse auf dem iPhone in Safari öffnen → Teilen → **Zum Home-Bildschirm** → App öffnen →
   anmelden → Einstellungen → **Benachrichtigungen aktivieren**.
5. Kurzbefehl einrichten: [docs/iphone-kurzbefehl.md](docs/iphone-kurzbefehl.md).
6. Optional Instagram verbinden: [docs/instagram.md](docs/instagram.md).

## Erste Testproduktionen
Die Fokus-Themen **Schoko-Hotel**, **Weihnachtsmarkt Westerstede**, **Weihnachten in Salzburg** und
**DIY- und 3D-Druck-Projekte** sind in der Markenkonfiguration hinterlegt. Das Radar priorisiert sie, sobald
entsprechendes Material importiert ist, und entscheidet je nach vorhandenem Material über Format und Strategie.
Dafür einfach die passenden Aufnahmen ins Album „Studio“ legen.

## Datenschutz
- Nur explizit freigegebenes Material (Album „Studio“ oder bewusster Upload).
- Automatische Sperre: erkennbares Kind (nicht freigebbar), private Inhalte, Screenshots. Gesperrtes lässt sich in der Library prüfen.
- Bucket privat, Medien nur mit Login. Instagram bekommt zeitlich begrenzte, signierte Links nur für freigegebene Renderings.
- Zugangsdaten im Secret Manager; Login-Rate-Limit; HttpOnly-Session-Cookie.

## Entwicklung
```bash
npm install
cp .env.example .env   # Werte setzen
node --env-file=.env src/server.js
npm test               # End-to-End-Test mit KI-Stub (synthetische Testbilder, keine API-Kosten)
node scripts/render-selftest.mjs /tmp/out   # Render-Selbsttest
```
Systemvoraussetzungen lokal: Node 22, ffmpeg; Schriften aus `assets/fonts` installieren (macOS: Doppelklick, Linux: `~/.fonts`).

## Grenzen (ehrlich)
- iOS lässt Web-Apps nicht im Hintergrund auf die Mediathek zugreifen. Die Kurzbefehl-Automation ist der zuverlässige Weg.
- Musik aus der Instagram-Bibliothek kann per API nicht angehängt werden. Das Studio empfiehlt Musik mit Suchbegriffen;
  Reels mit Musik postet Lisa selbst (Video + Caption liegen bereit).
- Sprachnotizen werden gespeichert; Live-Transkription nutzt die Spracherkennung des Browsers, falls verfügbar.
