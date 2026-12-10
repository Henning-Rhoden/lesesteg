# Screenshots

Die Aufnahmen zeigen die gebaute Chrome-Erweiterung in Chromium mit einem temporären Profil und einer lokalen Testseite (`127.0.0.1`). Das Popup wurde über die tatsächliche Chrome-Action geöffnet. Die Screenshots zeigen die deutsche Oberfläche; die Erweiterung ist auch auf Englisch verfügbar. Es handelt sich nicht um echte KI- oder DeepL-Übersetzungen.

- `popup-hell.png`, `popup-dunkel.png`: natives Erweiterungs-Popup im Grundzustand.
- `popup-domainlisten.png`: natives Popup mit geöffneten Domainlisten.
- `einstellungen.png`, `einstellungen-dunkel.png`, `einstellungen-schmal.png`: Optionen, auch im schmalen Browserfenster.
- `einstellungen-fehler.png`: ungültiger Testwert und zugeordnete Fehlermeldung.
- `about.png`, `about-dunkel.png`: About-Seite.
- `auswahl-popover.png`: Auswahlkarte auf einer lokalen Testseite mit simuliertem Sprachmodell.
- `deepl-bestaetigung.png`, `deepl-bestaetigung-dunkel.png`: Bestätigung in einem isolierten Test mit simuliertem DeepL-Schlüssel und ohne echten Versand.

Erneut erzeugen:

```sh
npm run build:extension
CHROME_PATH=/pfad/zu/chrome npm run screenshots
CHROME_PATH=/pfad/zu/chrome SAVE_GUI_SCREENSHOTS=1 npm run test:browser:audit
CHROME_PATH=/pfad/zu/chrome SAVE_GUI_SCREENSHOTS=1 npm run test:browser:gui
```

Die Ausgabe hängt von Browser, Betriebssystem, Schriftarten und Darstellungseinstellungen ab. Prüfumfang und verbleibende Grenzen stehen in `../TEST_RESULTS.md`.
