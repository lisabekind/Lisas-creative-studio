# Instagram-Insights (optional, kostenlos)

Das Studio liest Reichweite, Views, Saves, Shares und Follower und lernt daraus.
Es **veröffentlicht nie selbst**: Du gibst frei und postest in Instagram, mit Musik aus der Instagram-Bibliothek.

1. Stelle dein Instagram-Konto auf **Creator** oder **Business** um (Instagram → Einstellungen → Kontotyp).
2. Lege unter developers.facebook.com eine App an (Typ „Business“) und füge das Produkt **Instagram** („API setup with Instagram login“) hinzu.
3. Erzeuge dort für dein Konto einen **Zugriffstoken**. Er hält 60 Tage, danach musst du ihn erneuern.
   Lesende Berechtigungen reichen: `instagram_business_basic`, `instagram_business_manage_insights`.
4. Trage den Token **nicht** in die App oder ein Repository ein, sondern in die Cloud-Umgebung der Studio-Aufgabe:
   - Speichere ihn auf claude.ai/code → Umgebung des Studio-Laufs → als Geheimnis bzw. Umgebungsvariable `INSTAGRAM_TOKEN`.
   - Erlaube den Host `graph.instagram.com` im Netzwerkzugriff.
5. Ab dem nächsten Studio-Lauf erscheinen Zahlen unter **Mehr → Insights**.

Beiträge, die du als „selbst gepostet“ markierst, ordnet das Studio automatisch zu. Dafür vergleicht es den Anfang der Caption.
