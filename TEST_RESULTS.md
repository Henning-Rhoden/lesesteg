# Testergebnisse

Stand: 2026-12-26 · Version 1.7.0

Dieser Prüfstand belegt, was automatisiert geprüft wurde. Er belegt **keine** erfolgreiche echte Übersetzung mit den Browser-Modellen und **keinen** echten DeepL-Versand.

## Umgebung

- Linux, Node.js 22.24.0, npm 12.2.1
- Chrome for Testing 145.0.7632.6 (Playwright-Chromium 1255), headless
- Gebrandetes Google Chrome ignoriert seit Version 137 `--load-extension` und ist für die Suiten nicht nutzbar

## Automatisierte Prüfungen

| Befehl                 | Ergebnis                                                           |
| ---------------------- | ------------------------------------------------------------------ |
| `npm run lint`         | pass                                                               |
| `npm run format:check` | pass                                                               |
| `npm run check:docs`   | pass, alle lokalen Doku-Links vorhanden                            |
| `npm run typecheck`    | pass, beide TypeScript-Projekte                                    |
| `npm test`             | 62 Tests, 62 pass, 0 fail                                          |
| `npm run build`        | pass: Extension, ZIPs (Chrome/Edge), Website, `website-ready`-Sync |
| `npm audit --omit=dev` | 0 Schwachstellen                                                   |

Testverteilung: `content.test.mjs` 33, `background.test.mjs` 9, `i18n.test.mjs` 7, `consistency.test.mjs` 4, `detection.test.mjs` 3, `deepl.test.mjs` 2, `about-page.test.mjs` 2, `async.test.mjs` 2.

Zusätzlich abgedeckt: About-Seite ohne `localStorage`, `_locales`-Parität, unbenutzte Message-Keys, Sprachnamen aller angebotenen Codes (inklusive `zh-Hant`), Versionsgleichheit, identische Chrome-/Edge-ZIPs, chinesische Sprachvarianten (`zh-TW`/`zh-Hant`), DeepL-Sprachmapping, Tastenkürzel vor abgeschlossener Initialisierung, schmale Hinweise, verzögerte Auswahlkarten, Schriftsystem-Erkennung (Griechisch, Arabisch, Hebräisch, Koreanisch, Devanagari, Thai, Chinesisch, Japanisch), DeepL-Schlüsselprüfung, Nachrichtentypen, `TimeoutError`, verzögerter MutationObserver und statische `innerHTML`-Vorlagen.

Der Build-Umbau (`scripts/restructure-extension.mjs`) liest die Bundle-Namen aus den Loader-Dateien und prüft danach alle Manifest-Verweise auf vorhandene Dateien. Die verwaiste ZIP im Projektwurzel wird nicht mehr erzeugt.

## Browser-Prüfungen

| Befehl                                                   | Ergebnis                                                                                                                                                                                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHROME_PATH=<Chromium> npm run test:browser`            | pass: Extension lädt, Einstellungen und Slider speichern, Auswahl öffnet, Website und ZIP werden ausgeliefert; Website-Kontraste ≥ 4,5:1; Hero-Bild lädt über HTTP und `file://`; Website und About-Seite wechseln Deutsch/Englisch |
| `CHROME_PATH=<Chromium> npm run test:browser:gui`        | pass: Kontraste, Responsive, Feldvalidierung, Tastaturfokus, Escape, Forced Colors; Popup und Options wechseln die Oberflächensprache; GUI-Test wartet auf die Bereitschaft des Content Scripts                                     |
| `CHROME_PATH=<Chromium> npm run test:browser:regression` | pass: Hover, gemockte Inline-/Replace-/Cache-/Restore-/Frame-Pfade, ausgeschlossene Sprache, Subdomain-Schutz, Dialogrolle und Schließen per Klick außerhalb                                                                        |
| `CHROME_PATH=<Chromium> npm run test:browser:audit`      | pass: Einstellungskonflikte, ungültige Domains, editierbare Ausnahme, geschützte Cloud-Bestätigung, Wiederherstellung, begrenztes Popover, hängender Detektor                                                                       |

Die vier Browser-Suiten wurden zuletzt am 2026-12-16 mit dem genannten Chromium für Version 1.6.3 bestanden. Für Version 1.7.0 wurden sie in der lokalen Umgebung **nicht erneut ausgeführt**, weil dort kein Chromium mit `--load-extension` verfügbar war (nur gebrandetes Google Chrome). Ein neuer CI-Lauf steht daher aus. Der Smoke-Test prüft auch die neue Willkommensseite (`src/welcome.html`) mit lokalisiertem Titel, drei Schritten und funktionierendem „Loslesen“-Knopf.

Screenshots: zuletzt mit Brave erzeugt; der Lauf ist nicht Teil der CI.

Store-Unterlagen: `npm run chrome:assets` erzeugt vier dunkle Screenshots je Sprache in 1280 × 800 und ein Promo-Tile in 440 × 280 und kopiert die Grafiken zusätzlich nach `edge/`; Maße, PNG-Typ ohne Alpha und Dateinamen wurden geprüft. ZIP, Screenshots, Promo-Tile und Listing-Texte liegen gebündelt unter `chrome/` und `edge/`. Der Build schreibt das ZIP nach `chrome/Lesesteg-Chrome-Extension.zip`, `edge/Lesesteg-Edge-Extension.zip` und `public/downloads/Lesesteg-Chrome-Extension.zip`; ein Test prüft gleiche Pakete und Version 1.7.0. Auch der Asset-Lauf ist nicht Teil der CI.

Die Browser-Regressionen mocken KI- und DeepL-Aufrufe. Sie belegen keine echte Modell- oder DeepL-Übersetzung.

## Nicht abgedeckt / manuell zu prüfen

- Echte Spracherkennung und Übersetzung mit den Browser-Modellen auf unterstütztem Chrome Desktop (138+) und Microsoft Edge (148+)
- Echter DeepL-Free-/Pro-Zugang inklusive Berechtigungsdialog
- Natives Tastenkürzel `Alt+T` im eigenen Browserprofil
- Verhalten auf produktiven Websites, in Frames und bei sehr langen Seiten
- Sichtprüfung nach Browser- oder Modellupdates

## Bekannte Dev-Abhängigkeiten

`npm audit` meldet 4 moderate Schwachstellen in der reinen Build-Kette `@crxjs/vite-plugin → node-html-parser → css-select → css-what`. Sie sind nicht Teil der ausgelieferten Extension. Der angebotene Fix würde `@crxjs/vite-plugin` auf 2.3.0 zurückstufen und wurde deshalb bewusst nicht erzwungen.

## Offene manuelle Prüfungen

- Echte Browser-Modell- und DeepL-Tests stehen aus.
- Verhalten auf produktiven Websites, in Frames und bei sehr langen Seiten sowie eine Sichtprüfung nach Browser- oder Modellupdates stehen aus.
