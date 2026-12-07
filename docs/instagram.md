# Instagram verbinden

Die Verbindung ist optional. Ohne sie produziert das Studio trotzdem alles. Du lädst Video oder Slides
und die Caption aus der App und postest selbst. Mit Verbindung kommen hinzu:

- **Insights**: Reichweite, Views, Saves, Shares und Follower fließen täglich in die Learnings und damit in die Strategie.
- **Automatisches Veröffentlichen**: nur für Beiträge, die du freigegeben **und** einzeln mit Zeitpunkt bestätigt hast.

> Hinweis zu Musik: Über die offizielle API lassen sich keine Titel aus der Instagram-Musikbibliothek
> anhängen. Reels mit Musik postest du am besten selbst. Die Musikempfehlung inkl. Suchbegriffe steht im Beitrag.

## Voraussetzungen
- Instagram-Konto als **Creator** oder **Business** (Instagram → Einstellungen → Kontotyp).

## Token erzeugen (einmalig, ca. 10 Minuten am Mac/iPad)
1. developers.facebook.com → **Meine Apps** → **App erstellen** → Anwendungsfall
   **„Instagram-API verwalten (Messaging und Content)“** bzw. *Instagram API with Instagram Login*.
2. In der App: **Instagram → API-Einrichtung mit Instagram-Login**.
3. Unter *Zugangstoken generieren* das Konto **lisa.be.kind** hinzufügen und anmelden.
   Berechtigungen: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights`.
4. **Token generieren** und kopieren (langlebiger Token, 60 Tage).
5. Studio-App → Mehr → Einstellungen → Instagram → Token einfügen → **Verbinden**.

Der Token wird mit AES-256-GCM verschlüsselt gespeichert und vom Studio wöchentlich automatisch
verlängert. Trennen ist jederzeit in den Einstellungen möglich.

Für ein eigenes Konto braucht die Meta-App **keine App-Prüfung**. Du bist als Admin/Tester eingetragen.
