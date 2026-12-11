# Testergebnisse

Stand: 2026-12-11 · Version 1.6.2

Dieser Prüfstand belegt, was automatisiert geprüft wurde. Er belegt **keine** erfolgreiche echte Chrome-KI-Übersetzung und **keinen** echten DeepL-Versand.

## Umgebung

- Linux, Node.js 22.24.0, npm 12.2.1
- Chrome for Testing 145.0.7632.6 (Playwright-Chromium 1255), headless
- Gebrandetes Google Chrome ignoriert seit Version 137 `--load-extension` und ist für die Suiten nicht nutzbar

## Automatisierte Prüfungen

| Befehl                 | Ergebnis                                            |
| ---------------------- | --------------------------------------------------- |
| `npm run lint`         | pass                                                |
| `npm run format:check` | pass                                                |
| `npm run check:docs`   | pass, alle lokalen Doku-Links vorhanden             |
| `npm run typecheck`    | pass, beide TypeScript-Projekte                     |
| `npm test`             | 48 Tests, 48 pass, 0 fail                           |
| `npm run build`        | pass: Extension, ZIP, Website, `website-ready`-Sync |
| `npm audit --omit=dev` | 0 Schwachstellen                                    |

Testverteilung: `content.test.mjs` 28, `background.test.mjs` 7, `i18n.test.mjs` 7, `about-page.test.mjs` 2, `async.test.mjs` 2, `consistency.test.mjs` 2.

Zusätzlich abgedeckt: About-Seite ohne `localStorage`, `_locales`-Parität, unbenutzte Message-Keys, Sprachnamen aller angebotenen Codes und Versionsgleichheit.

## Browser-Prüfungen

| Befehl                                                   | Ergebnis                                                                                                                                                                                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHROME_PATH=<Chromium> npm run test:browser`            | pass: Extension lädt, Einstellungen und Slider speichern, Auswahl öffnet, Website und ZIP werden ausgeliefert; Website-Kontraste ≥ 4,5:1; Hero-Bild lädt über HTTP und `file://`; Website und About-Seite wechseln Deutsch/Englisch |
| `CHROME_PATH=<Chromium> npm run test:browser:gui`        | pass: Kontraste, Responsive, Feldvalidierung, Tastaturfokus, Escape, Forced Colors; Popup und Options wechseln die Oberflächensprache                                                                                               |
| `CHROME_PATH=<Chromium> npm run test:browser:regression` | pass: Hover, gemockte Inline-/Replace-/Cache-/Restore-/Frame-Pfade, ausgeschlossene Sprache, Subdomain-Schutz, Dialogrolle und Schließen per Klick außerhalb                                                                        |
| `CHROME_PATH=<Chromium> npm run test:browser:audit`      | pass: Einstellungskonflikte, ungültige Domains, editierbare Ausnahme, geschützte Cloud-Bestätigung, Wiederherstellung, begrenztes Popover, hängender Detektor                                                                       |

Zusätzlich prüft ein separater CI-Job (`.github/workflows/ci.yml`, Job `browser`) alle vier Suiten mit dem von Playwright installierten Chromium. Der Smoke-Test prüft auch die neue Willkommensseite (`src/welcome.html`) mit lokalisiertem Titel, drei Schritten und funktionierendem „Loslesen“-Knopf.

Screenshots: zuletzt mit Brave erzeugt; der Lauf ist nicht Teil der CI.

Store-Unterlagen: `npm run chrome:assets` erzeugt vier dunkle Screenshots je Sprache in 1280 × 800 und ein Promo-Tile in 440 × 280; Maße, PNG-Typ ohne Alpha und Dateinamen wurden geprüft. ZIP, Screenshots, Promo-Tile und Listing-Texte liegen gebündelt unter `chrome/`. Auch dieser Lauf ist nicht Teil der CI.

Die Browser-Regressionen mocken KI- und DeepL-Aufrufe. Sie belegen keine echte Modell- oder DeepL-Übersetzung.

## Nicht abgedeckt / manuell zu prüfen

- Echte Chrome-KI-Spracherkennung und Übersetzung auf unterstütztem Chrome Desktop
- Echter DeepL-Free-/Pro-Zugang inklusive Berechtigungsdialog
- Natives Tastenkürzel `Alt+T` im eigenen Browserprofil
- Verhalten auf produktiven Websites, in Frames und bei sehr langen Seiten
- Sichtprüfung nach Browser- oder Modellupdates

## Bekannte Dev-Abhängigkeiten

`npm audit` meldet 4 moderate Schwachstellen in der reinen Build-Kette `@crxjs/vite-plugin → node-html-parser → css-select → css-what`. Sie sind nicht Teil der ausgelieferten Extension. Der angebotene Fix würde `@crxjs/vite-plugin` auf 2.3.0 zurückstufen und wurde deshalb bewusst nicht erzwungen.

## Release-Blocker

- Hero-Bild ist KI-generiert; Rechte an KI-Ausgaben und Nutzungsbedingungen vor Veröffentlichung prüfen.
- Die Datenschutzinformation ist keine vollständige rechtliche Erklärung; Betreiberangaben fehlen.
- Echte Chrome-KI- und DeepL-Tests stehen aus.
