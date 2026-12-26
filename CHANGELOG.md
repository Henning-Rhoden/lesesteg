# Änderungen

## 1.7.0 – Wartung, Sicherheit und Erkennung

- **Struktur:** Das Content-Script in Module geteilt: `content/overlay.ts` (Oberfläche), `content/color.ts` (Kontrastfarben), `content/detection.ts` (Textbereinigung und Heuristik) sowie `shared/protocol.ts` (typisierte Nachrichten zwischen Seiten, Content-Script und Service Worker).
- **Sichere Oberfläche:** Das Übersetzungs-Ausgabefenster baut sein HTML ohne eingebettete Texte; das „Original anzeigen“-Label wird über `textContent` gesetzt und bei Sprachwechsel aktualisiert. Ein Test verhindert dynamische Werte in `innerHTML`-Vorlagen.
- **Fehlerbehandlung:** Zeitüberschreitungen werfen eine eigene `TimeoutError`-Klasse; die Übersetzungs-Weiche prüft nicht mehr auf einen deutschen Fehlertext.
- **Seitenleistung:** Der MutationObserver läuft nur noch, solange mindestens eine Übersetzung auf der Seite steht, und wird danach wieder abgeschaltet. Seiten ohne offene Übersetzung sparen sich die Callback-Kosten.
- **Erkennung:** Die lokale Heuristik erkennt zusätzlich Griechisch, Arabisch, Hebräisch, Koreanisch, Devanagari, Thai, Chinesisch und Japanisch über ihre Schriftsysteme. Traditionelles Chinesisch (`zh-Hant`) ist als feste Zielsprache wählbar und wird an DeepL korrekt als `ZH-HANT` gesendet.
- **DeepL-Schlüssel:** Offensichtlich ungültige Eingaben (leer, zu kurz, mit Leerzeichen oder Zeilenumbrüchen) werden vor dem Speichern abgewiesen.
- **Build:** `scripts/restructure-extension.mjs` liest die Bundle-Namen aus den Loader-Dateien und prüft nach dem Umbau alle Manifest-Verweise. Die verwaiste ZIP im Projektwurzel wird nicht mehr geschrieben.
- **Tests:** Neue Tests für Schriftsystem-Erkennung, DeepL-Schlüsselprüfung, Nachrichtentypen, `TimeoutError`, den verzögerten MutationObserver und statische `innerHTML`-Vorlagen.
- **Doku:** README, README.en, ABOUT, Extension-README und TEST_RESULTS auf Version 1.7.0 aktualisiert.

## 1.6.3 – Audit-Korrekturen und Edge-Paketbau

- Content Script merkt sich ein Tastenkürzel, das vor dem Laden der Einstellungen eintrifft, und führt es nach der Initialisierung aus; `GET_HOST` meldet die Bereitschaft. Der GUI-Test wartet auf die Bereitschaft, bevor er das Kürzel sendet.
- `npm run build` schreibt das ZIP zusätzlich nach `edge/Lesesteg-Edge-Extension.zip`; `npm run chrome:assets` kopiert Store-Grafiken auch nach `edge/`. Ein Konsistenztest prüft gleiche ZIPs und die Manifestversion.
- Browserneutralität: Chrome-Formulierungen in Oberfläche, About, Website, README, ABOUT und PRIVACY durch browserneutrale Texte beziehungsweise Chrome/Edge-Angaben ersetzt. Der Shortcut-Link wechselt in Edge auf `edge://extensions/shortcuts`.
- Sprachen: `zh-TW`, `zh-HK`, `zh-MO` und `zh-Hant` gelten als traditionelles Chinesisch (`zh-Hant`). DeepL erhält als Ziel `ZH-HANT` und als chinesische Quelle `ZH`; Sprachausschlüsse erfassen beide chinesischen Schriftsysteme.
- Datenschutz und UX: Beim Ausschalten des DeepL-Fallbacks werden DeepL-Cache und ausstehende DeepL-Angebote verworfen. Hinweise bleiben auch bei schmalen Fenstern sichtbar. Die Auswahlkarte erscheint bei langsamer Erkennung nach 250 ms statt erst nach dem Timeout. Toter Code im MutationObserver entfernt.
- Website: „Alt+T“ statt „⌥T“, übersetzte Wortmarke („ON DEVICE“ / „LOKAL GERÄT“), Download- und Installationstexte für Chrome und Edge, aktualisierte About-Seite sowie `og:image` und `og:url` für soziale Vorschauen.
- Doku und Tests: README, README.en, ABOUT, PRIVACY-Fassung 1.1, Datenschutzseiten, TEST_RESULTS, Store-Listings, Extension-README und CI-Actions aktualisiert; Tests für Sprachvarianten, DeepL-Sprachmapping, ZIP-Gleichheit, Bereitschaft, schmale Hinweise und langsame Erkennung ergänzt. Version 1.6.3.

## 1.6.2 – Lesesteg, Browserneutral und Edge-Unterlagen

- Umbenennung des Projekts auf Lesesteg in Manifest, Oberfläche, Storage-Key, ZIP und Dokumentation.
- Lokale Übersetzungen werden browserneutral als „Browser“ statt „Chrome“ gekennzeichnet; Microsoft-Edge-Unterlagen mit Listing, ZIP, Screenshots und Upload-Anleitung ergänzt.
- Installationsanleitung für die manuelle Installation aus dem GitHub-Release ergänzt.
- Store-Grafiken: vier dunkle Screenshots je Sprache in 1280 × 800 und ein Promo-Tile in 440 × 280, reproduzierbar über `npm run chrome:assets`.
- Store-Listing-Texte auf Deutsch und Englisch inklusive Single-Purpose-, Berechtigungs- und Datennutzungsangaben.
- Publikationsunterlagen liegen gesammelt unter `chrome/`; der Build legt das Store-ZIP dort ab.
- Vollständige, zweisprachige Datenschutzerklärung für Erweiterung und Website; zusätzlich als eigenständiges GitHub-Pages-Projekt unter `privacy-pages/`.
- Willkommensseite beim ersten Installieren mit drei Schritten, Einstellungs-Link und „Loslesen“.
- Auswahlkarte ist jetzt ein Dialog und schließt bei einem Klick außerhalb.
- Spracherkennung läuft erst bei Hover, Fokus, Auswahl oder Tastenkürzel statt vorab für alle sichtbaren Absätze.
- CI führt die vier Browser-Suiten mit Chrome for Testing aus; Lockfile verweist nur noch auf `registry.npmjs.org`.

## 1.6.1 – Sprach- und Doku-Feinschliff

- Deutsche Formulierung der Übersetzungsaktion korrigiert.
- Options-Seite: dynamische Statusmeldungen werden beim Sprachwechsel nicht mehr auf Standardtexte zurückgesetzt.
- About-Seite: Sprachwahl funktioniert auch ohne `localStorage`.
- DeepL-Aktivierung räumt optionale Berechtigungen bei Fehlern auf; Init-Race behoben.
- Website-Snapshot prüft den vorhandenen Download; Screenshot-Lauf mit fester Locale und englischen Aufnahmen.
- Sprachliste erweitert; tote Message-Keys und ungenutzter Code entfernt.
- Tests für About-Seite, `_locales`-Parität, unbenutzte Keys und Sprachnamen ergänzt.

## 1.6.0 – Zweisprachige Oberfläche

- Deutsche und englische Oberfläche für Erweiterung und Website; automatisch nach Browsersprache, manueller Override in den Einstellungen.
- Englisch ist Fallback für nicht unterstützte Browsersprachen; die Zielsprache der Übersetzung bleibt davon getrennt.
- Typisierte Message-Kataloge, lokalisierte Manifest-Texte und lokalisierte Sprachnamen über `Intl.DisplayNames`.
- Website mit Sprachumschalter und zweisprachiger About-Seite.
- Tests für Katalogparität, englische Overlay-Texte und Sprachauflösung ergänzt.

## 1.5.1 – Audit-Korrekturen und Projektpflege

- Prettier, ESLint, CI, Doku-Link-Prüfung und `TEST_RESULTS.md` ergänzt; `website-ready/` wird als Deploy-Snapshot synchronisiert.
- Popup und Einstellungen: unbekannte Zielsprache bleibt sichtbar; Domainlisten sind bis zum Laden gesperrt; DeepL-Schlüssel wird bei fehlgeschlagener Aktivierung zurückgerollt.
- Auswahlhinweis: ein neuer Hinweis wird nicht mehr vom alten Timer ausgeblendet; Bestätigungsseite schließt nach verbrauchtem Auftrag sauber.
- Abgelaufene Cloud-Aufträge werden zusätzlich bei Browserstart und Update bereinigt.
- Website: relative Pfade für Bild, Download und Unterseiten; Favicon und Social-Meta ergänzt; Textkontraste und Mindestschriftgrößen verbessert; doppelte beziehungsweise ungenutzte CSS-Regeln entfernt.
- Version und Dokumentation auf 1.5.1 aktualisiert. Keine echte KI- oder DeepL-Übersetzung wird durch Tests behauptet.

## 1.5.0 – Lesbarkeit & Bedienbarkeit

- Relevante Hilfstexte und Statusanzeigen vergrößert und Hell-/Dunkelkontraste verbessert; gemeinsame visuelle Grundwerte ergänzt.
- Native Popup-Breite erhalten, Popup als Tab für schmale Ansichten angepasst; lange Hostnamen umbrechen statt abschneiden.
- Speicherhinweise präzisiert und Domainfehler sowie Konflikte mit betroffenen Feldern verknüpft; bestehende Speicherlogik bleibt erhalten.
- Auswahlkarte mit Escape schließbar, Tastaturkürzel fokussiert Sprachwahl; Fokus bei Schließen zurück zum Ausgangselement, soweit möglich.
- DeepL-Prüfansicht, Tastaturfokus, Forced-Colors-Unterstützung und Ansichten auf schmalen Bildschirmen verbessert. Datenschutz- und Bestätigungsschutz bleiben unverändert.
- Deutsche und englische Readmes, About, GUI-Regressionen und dokumentierte Screenshots aktualisiert.

## 1.4.0 – Oberfläche & Dokumentation

- Popup, Einstellungen und DeepL-Bestätigung visuell modernisiert; helle und dunkle Darstellung überarbeitet.
- About-Button im Popup und in den Einstellungen mit Autor, Lizenz und Funktionsübersicht ergänzt.
- Deutsche und englische README, vollständigen GPLv3-Lizenztext sowie echte Chromium-Screenshots unter `docs/` ergänzt.
- Autor und Entwickler: Henning Rhoden (Henne).

## 1.3.0 – Fehlerkorrekturen, keine neuen Features

- DeepL: Bestätigung in eigenem Erweiterungs-Tab statt im von Webseiten manipulierbaren DOM; synthetische Klicks blockiert, einmalige Aufträge und Prüfung von Ursprung, Tab, Einstellungen und Textkontext.
- Domainregeln für IDN, IPv6, abschließende Punkte und `www` korrigiert; ungültige Eingaben werden gemeldet. Bereits in 1.2 entfernte `www`-Präfixe müssen manuell überprüft werden.
- Konkurrierende Änderungen verschiedener Einstellungsoberflächen werden feldweise übernommen; bearbeitete Listen gezielt gespeichert.
- Entfernte Ersetzen-Ausgabe stellt Original wieder her; editierbare Bereiche bei Auswahl umfassender ausgeschlossen.
- Zeitlimit für hängende Spracherkennung und scrollbare, viewport-begrenzte Auswahlkarte ergänzt.
- Website-Buildquellen eingeschränkt, Dummy-Menü entfernt und ungenaue Produkttexte angepasst; Tests und Dokumentation aktualisiert.

## 1.2.0

- Hover über verschachtelte Elemente und unmittelbares Wiederanzeigen nach Wiederherstellen korrigiert.
- Sprach-Ausschlüsse gelten auch bei manueller Auswahl.
- Subdomain-Ausnahmen verhindern das unbeabsichtigte Entfernen übergeordneter Sperren. Domainlisten und Ausnahmen sind im Popup bearbeitbar.
- Entfernte übersetzte Knoten bereinigt, Verfügbarkeitsabfragen erneut versuchbar und Zeitlimits mit Abbruch für Chrome-KI-Operationen ergänzt.
- DeepL-Deaktivierung ohne zuvor erteilte Berechtigung repariert; ein fehlgeschlagener Berechtigungsentzug wird ausdrücklich gemeldet.
- Darstellbaren Rahmen und Anpassung der Standardfarbe an die Systemdarstellung ergänzt.
- Regressionstests für die gefundenen Fälle ergänzt. Native Chrome-/DeepL-Übersetzung und Shortcut bleiben gesondert manuell zu prüfen.

## 1.1.0

- Pausieren, Queue-Begrenzung, Observer-Lebenszyklus und Wiederherstellung inklusive CSS-Priorität überarbeitet.
- Exakten Übersetzungscache, begrenzten Erkennungscache und Auftragszuordnung gegen veraltete asynchrone Ergebnisse ergänzt.
- Modellverfügbarkeit neu prüfen, Sprachmodell per Nutzerinteraktion vorbereiten und manuelle Ausgangssprache wählen.
- DeepL als standardmäßig deaktivierten, ausdrücklich bestätigten optionalen Fallback ergänzt.
- Synchronisierte Einstellungen über den Service Worker seriell und feldweise aktualisieren; Fehlermeldungen, Sprachliste und Slider-Speichern verbessert.
- Übersetzungssprache und Anbieter kennzeichnen, Dark Mode ergänzen und Hinweise zu Datenschutz und Einschränkungen präzisieren.
- Installierbares ZIP beim Build erzeugen, fehlenden Website-Download schließen, Dokumentation und Tests ergänzen.

Echte Chrome-KI-Modellübersetzungen und ein echter DeepL-Zugang sind zusätzlich manuell zu testen.
