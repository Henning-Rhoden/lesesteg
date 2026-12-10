# Testergebnisse

Stand: 2026-12-10 · Version 1.6.1

Dieser Prüfstand belegt, was automatisiert geprüft wurde. Er belegt **keine** erfolgreiche echte Chrome-KI-Übersetzung und **keinen** echten DeepL-Versand.

## Umgebung

- Linux, Node.js 22.24.0, npm 12.2.1
- Brave Browser für DOM-/GUI-Tests
- Google Chrome installiert, aber `--load-extension` im Test nicht nutzbar

## Automatisierte Prüfungen

| Befehl                 | Ergebnis                                            |
| ---------------------- | --------------------------------------------------- |
| `npm run lint`         | pass                                                |
| `npm run format:check` | pass                                                |
| `npm run check:docs`   | pass, alle lokalen Doku-Links vorhanden             |
| `npm run typecheck`    | pass, beide TypeScript-Projekte                     |
| `npm test`             | 44 Tests, 44 pass, 0 fail                           |
| `npm run build`        | pass: Extension, ZIP, Website, `website-ready`-Sync |
| `npm audit --omit=dev` | 0 Schwachstellen                                    |

Testverteilung: `content.test.mjs` 24, `background.test.mjs` 7, `i18n.test.mjs` 7, `about-page.test.mjs` 2, `async.test.mjs` 2, `consistency.test.mjs` 2.

Zusätzlich abgedeckt: About-Seite ohne `localStorage`, `_locales`-Parität, unbenutzte Message-Keys, Sprachnamen aller angebotenen Codes und Versionsgleichheit.

## Browser-Prüfungen

| Befehl                                                               | Ergebnis                                                                                                                                                                                                                            |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHROME_PATH=/usr/bin/brave-browser npm run test:browser`            | pass: Extension lädt, Einstellungen und Slider speichern, Auswahl öffnet, Website und ZIP werden ausgeliefert; Website-Kontraste ≥ 4,5:1; Hero-Bild lädt über HTTP und `file://`; Website und About-Seite wechseln Deutsch/Englisch |
| `CHROME_PATH=/usr/bin/brave-browser npm run test:browser:gui`        | pass: Kontraste, Responsive, Feldvalidierung, Tastaturfokus, Escape, Forced Colors; Popup und Options wechseln die Oberflächensprache                                                                                               |
| `CHROME_PATH=/usr/bin/brave-browser npm run test:browser:regression` | nicht ausführbar: Brave stellt `Translator`/`LanguageDetector` nicht bereit                                                                                                                                                         |
| `CHROME_PATH=/usr/bin/brave-browser npm run test:browser:audit`      | nicht ausgeführt: gleiche Voraussetzung wie Regression                                                                                                                                                                              |

Screenshots: `CHROME_PATH=/usr/bin/brave-browser npm run screenshots` pass. Deutsche und englische Aufnahmen für Popup, Einstellungen und About erzeugt; responsive Breiten 320/390/1180 geprüft.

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
