# Datenschutz – technische Projektinformation

Dies ist eine technische Beschreibung und keine vollständige rechtliche Datenschutzerklärung. Verantwortliche Stelle, Kontakt, Rechtsgrundlagen, Speicherfristen bei Drittanbietern und gegebenenfalls weitere Pflichtangaben muss der Betreiber vor Veröffentlichung selbst ergänzen und prüfen.

## Erweiterung

- **Webseitenzugriff:** `<all_urls>` ermöglicht dem Content Script Zugriff auf unterstützte Webseiten. Die Domainlisten, spezifischen Ausnahmen und der globale Schalter beschränken die Aktivität der Erweiterung logisch, widerrufen aber nicht die von Chrome erteilten Host-Berechtigungen.
- **Lokal:** Standardmäßig analysiert die Erweiterung Texte lokal. Chrome verarbeitet Übersetzungen, soweit seine integrierten Modelle verfügbar sind. Chrome kann dazu Modelle übers Internet herunterladen. Temporäre Erkennungs- und Übersetzungscaches verbleiben für die Seitensitzung im Arbeitsspeicher.
- **Einstellungen:** `chrome.storage.sync` enthält beispielsweise Zielsprache, Oberflächensprache, Domainlisten, spezifische Ausnahmen und ob der optionale DeepL-Fallback aktiviert ist. Synchronisierung hängt von den Chrome-/Kontoeinstellungen ab.
- **DeepL optional:** Der API-Schlüssel und Tarif werden in `chrome.storage.local` abgelegt; der Speicherzugriff ist auf vertrauenswürdige Erweiterungskontexte beschränkt. Der Schlüssel ist nicht zusätzlich verschlüsselt und wird nicht per Chrome Sync gespeichert. Für den gewählten DeepL-Endpunkt wird eine optionale Berechtigung angefragt. Eine eigene Erweiterungsseite zeigt vor dem Versand Website, vollständigen Text und Sprachpaar und verlangt eine echte Bestätigung. Der einmalige Auftrag enthält den Text vorübergehend im vertrauenswürdigen `chrome.storage.session`; er verfällt nach 120 Sekunden und wird bei Bestätigung, Abbruch, Tab-Schließung oder späterer Bereinigung entfernt. Beim Browserende wird der Sitzungsspeicher gelöscht; ein schlafender Service Worker kann eine zeitgenaue Löschung verzögern. Beim bestätigten Fallback sendet die Erweiterung Text, Sprachcodes und den Schlüssel per HTTPS an DeepL; dabei entstehen technisch auch Verbindungsdaten. DeepL verarbeitet diese Daten nach seinen eigenen Bedingungen. Je nach Tarif können Kosten entstehen. Kein Versand ohne aktivierte Funktion und gesonderte Bestätigung des Textes.
- **Website:** Die erzeugte Landingpage verwendet Systemschriften und lokale Assets. Das Hosting kann davon unabhängig technisch notwendige Serverlogs oder andere Funktionen haben, die der Betreiber prüfen muss.
- **Pause:** Globale oder Domain-Pause stoppt die weitere Beobachtung und verwirft sichtbare Ausgaben. Eine bereits an DeepL gesendete Anfrage kann nicht zurückgeholt werden.

## Vor Veröffentlichung auszufüllen

- Verantwortliche Stelle mit Anschrift
- Kontakt für Datenschutzanfragen
- Hosting-Anbieter, Serverlogs und Speicherdauer
- Rechtsgrundlagen und Aufbewahrungsfristen
- Gültige Fassung der DeepL-Bedingungen

DeepL-Dokumentation: https://developers.deepl.com/docs/translate/translate-text-quickstart
