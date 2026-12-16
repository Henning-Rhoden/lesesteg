# Testergebnisse

Stand: 2026-12-16 · Version 1.6.3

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
| `npm test`             | 55 Tests, 55 pass, 0 fail                                          |
| `npm run build`        | pass: Extension, ZIPs (Chrome/Edge), Website, `website-ready`-Sync |
| `npm audit --omit=dev` | 0 Schwachstellen                                                   |

Testverteilung: `content.test.mjs` 32, `background.test.mjs` 9, `i18n.test.mjs` 7, `about-page.test.mjs` 2, `async.test.mjs` 2, `consistency.test.mjs` 3.

Zusätzlich abgedeckt: About-Seite ohne `localStorage`, `_locales`-Parität, unbenutzte Message-Keys, Sprachnamen aller angebotenen Codes, Versionsgleichheit, identische Chrome-/Edge-ZIPs, chinesische Sprachvarianten (`zh-TW`/`zh-Hant`), DeepL-Sprachmapping, Tastenkürzel vor abgeschlossener Initialisierung, schmale Hinweise und verzögerte Auswahlkarten.

## Browser-Prüfungen

| Befehl                                                   | Ergebnis                                                                                                                                                                                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHROME_PATH=<Chromium> npm run test:browser`            | pass: Extension lädt, Einstellungen und Slider speichern, Auswahl öffnet, Website und ZIP werden ausgeliefert; Website-Kontraste ≥ 4,5:1; Hero-Bild lädt über HTTP und `file://`; Website und About-Seite wechseln Deutsch/Englisch |
| `CHROME_PATH=<Chromium> npm run test:browser:gui`        | pass: Kontraste, Responsive, Feldvalidierung, Tastaturfokus, Escape, Forced Colors; Popup und Options wechseln die Oberflächensprache; GUI-Test wartet auf die Bereitschaft des Content Scripts                                     |
| `CHROME_PATH=<Chromium> npm run test:browser:regression` | pass: Hover, gemockte Inline-/Replace-/Cache-/Restore-/Frame-Pfade, ausgeschlossene Sprache, Subdomain-Schutz, Dialogrolle und Schließen per Klick außerhalb                                                                        |
| `CHROME_PATH=<Chromium> npm run test:browser:audit`      | pass: Einstellungskonflikte, ungültige Domains, editierbare Ausnahme, geschützte Cloud-Bestätigung, Wiederherstellung, begrenztes Popover, hängender Detektor                                                                       |

Die vier Browser-Suiten wurden lokal mit dem genannten Chromium bestanden. Ein neuer CI-Lauf nach diesen Änderungen steht aus; der zuvor rote GUI-Test wartet jetzt auf die Bereitschaft des Content Scripts, bevor er das Tastenkürzel sendet. Der Smoke-Test prüft auch die neue Willkommensseite (`src/welcome.html`) mit lokalisiertem Titel, drei Schritten und funktionierendem „Loslesen“-Knopf.

Screenshots: zuletzt mit Brave erzeugt; der Lauf ist nicht Teil der CI.

Store-Unterlagen: `npm run chrome:assets` erzeugt vier dunkle Screenshots je Sprache in 1280 × 800 und ein Promo-Tile in 440 × 280 und kopiert die Grafiken zusätzlich nach `edge/`; Maße, PNG-Typ ohne Alpha und Dateinamen wurden geprüft. ZIP, Screenshots, Promo-Tile und Listing-Texte liegen gebündelt unter `chrome/` und `edge/`. Der Build schreibt das ZIP nach `chrome/Lesesteg-Chrome-Extension.zip` und `edge/Lesesteg-Edge-Extension.zip`; ein Test prüft gleiche Pakete und Version 1.6.3. Auch der Asset-Lauf ist nicht Teil der CI.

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
