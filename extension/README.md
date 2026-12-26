# Lesesteg – Browser-Erweiterung 1.7.0

## Installation

ZIP entpacken. In Chrome `chrome://extensions` oder in Microsoft Edge `edge://extensions` öffnen, Entwicklermodus aktivieren, **Entpackte Erweiterung laden** wählen und den Ordner mit `manifest.json` auswählen. Bereits geöffnete Websites neu laden. Beim ersten Installieren öffnet sich eine kurze Erste-Schritte-Seite. Benötigt Chrome Desktop 138+ oder Microsoft Edge 148+ mit unterstützten Sprach-APIs; Version, Gerät, Sprachpaar und Website können die Verfügbarkeit einschränken.

## Nutzung

- Einen längeren fremdsprachigen Absatz ansteuern und den Badge anklicken.
- Alternativ mindestens 24 Zeichen markieren oder `Alt+T` verwenden. Im Auswahl-Popover lässt sich die Sprache bei Bedarf manuell wählen; Escape schließt die Karte. Beim Öffnen über das Tastenkürzel erhält die Sprachwahl den Fokus. Falls das Sprachmodell des Browsers herunterladbar ist, kann es dort ausdrücklich aktiviert werden.
- Im Popup Zielsprache, Darstellung und Website-Regel ändern; weitere Einstellungen befinden sich auf der Optionsseite. Dort lässt sich die Oberfläche auf Deutsch oder Englisch stellen oder automatisch der Browsersprache folgen. Die feste Zielsprache umfasst auch traditionelles Chinesisch (`zh-Hant`).
- Die Zielsprache der Übersetzung ist von der Oberflächensprache unabhängig. Einstellungen werden bei Änderung gespeichert (Textfelder beim Verlassen); Domainlisten im Popup werden über ihren eigenen Button gespeichert. Spezifischere Ausnahmen können eine übergeordnete Sperre für eine Subdomain aufheben; gleich spezifische Sperren gewinnen. Die Freigabeliste gilt zusätzlich. Ausgeschlossene Sprachen sind auch bei manueller Auswahl gesperrt.
- Standardmäßig wird lokal übersetzt. Bei aktiviertem DeepL-Fallback erscheint bei einem lokalen Fehler ein separater Bestätigungsschritt. Dieser öffnet eine getrennte Erweiterungsseite mit Website, Sprachpaar und vollständigem Text. Erst die echte Bestätigung dort sendet den Text an DeepL. Der Auftrag ist einmalig und zwei Minuten gültig. Modellaufbau und Übersetzung haben ein Zeitlimit von 120 Sekunden; bei sehr langsamen Downloads gegebenenfalls erneut versuchen.

## Datenschutz und DeepL

Für die Arbeit auf Webseiten ist der weitreichende Zugriff `<all_urls>` nötig. Bei einem Update von 1.2 Domainlisten prüfen: Frühere Versionen haben `www.` beim Speichern entfernt, was nicht automatisch rückgängig gemacht werden kann. Einstellungen einschließlich Domainlisten werden in `chrome.storage.sync` gespeichert und können synchronisiert werden. Übersetzungscaches existieren im Seitenspeicher. Ausstehende Cloud-Aufträge mit Text liegen vorübergehend im vertrauenswürdigen `chrome.storage.session`, sind zwei Minuten gültig und werden bei Bestätigung, Abbruch, Tab-Schließung oder späterer Bereinigung entfernt; bei schlafendem Worker ist zeitgenaues Löschen nicht garantiert. Der Browser kann Modelle herunterladen. Websites können von der Extension eingefügte Ausgaben möglicherweise erkennen; Shadow DOM ist keine Sicherheitsgrenze.

DeepL ist optional und zunächst aus. Für Free oder Pro wird ein eigener API-Schlüssel benötigt. Die Optionsseite fragt die zusätzliche Endpunktberechtigung ab. Der Schlüssel bleibt in `chrome.storage.local`, nicht in Sync, und ist auf vertrauenswürdige Erweiterungskontexte beschränkt, aber nicht zusätzlich verschlüsselt. Jeder Versand muss gesondert bestätigt werden. DeepL erhält dann den Text und Sprachcodes; Kosten und Datenschutzbedingungen deines Tarifs gelten. Die Option kann deaktiviert und der Schlüssel gelöscht werden. Eine bereits gesendete Anfrage kann nicht zurückgerufen werden.

## Build aus dem Projekt

Im Projektroot `npm ci` und `npm run build` ausführen. Die Extension liegt unter `extension/dist`; installierbare ZIPs liegen anschließend unter `chrome/`, `edge/` und unter `public/downloads`. Vor dem Build prüfen `npm run lint`, `npm run format:check`, `npm run typecheck` und `npm test` den Stand. Weitere Details, Einschränkungen und Testergebnisse stehen in der README und `TEST_RESULTS.md` des Gesamtprojekts.

Die nativen Browser-Modelle (Chrome und Edge), ein echter DeepL-Account und das native Shortcut müssen auf deinem System manuell getestet werden. Der Browser-Regressionstest simuliert die KI-APIs. Shadow DOM garantiert nicht die Vermeidung sämtlicher Konflikte mit fremden Seiten.

## Autor und Lizenz

Autor und Entwickler: Henning Rhoden (Henne). Lesesteg steht unter der GNU GPLv3 (GPL-3.0-only); der vollständige Lizenztext liegt als `License.md` bei. Fremdkomponenten und Bildmaterial können eigenen Rechten unterliegen. Über den About-Button im Popup oder in den Einstellungen findest du Autor, Lizenz und Funktionen.
