# Lesesteg

### Versteh mehr. Bleib im Lesefluss.

Lesesteg ist eine Browser-Erweiterung für Chrome und Microsoft Edge für Übersetzungen direkt auf Webseiten. Sie verbindet eine ruhige, aufgeräumte Oberfläche mit den lokalen Sprachmodellen des Browsers, individuellen Regeln und einem optionalen DeepL-Fallback.

**Autor & Entwickler:** Henning Rhoden (Henne)  
**Version:** 1.7.0 · **Lizenz:** [GNU GPLv3](License.md) · **Sprachen der Oberfläche:** Deutsch und Englisch

[English documentation](README.en.md) · [Über das Projekt](ABOUT.md) · [Datenschutz](PRIVACY.md) · [Testergebnisse](TEST_RESULTS.md)

> ### ⬇ [Lesesteg herunterladen](https://github.com/Henning-Rhoden/lesesteg/releases/latest) · [Installation](INSTALL.md)
>
> ZIP für Chrome oder Edge entpacken, `chrome://extensions` beziehungsweise
> `edge://extensions` öffnen, den Entwicklermodus einschalten und den Ordner mit
> `manifest.json` laden.

---

## Ein Blick auf Lesesteg

|                                     Inline-Übersetzung                                     |                                      Auswahlkarte                                       |
| :----------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------: |
| ![Inline-Übersetzung im dunklen Design](chrome/screenshots/de/01-inline-dark-1280x800.png) | ![Auswahlkarte im dunklen Design](chrome/screenshots/de/02-selection-dark-1280x800.png) |
|                                         **Popup**                                          |                                    **Einstellungen**                                    |
|        ![Popup im dunklen Design](chrome/screenshots/de/03-popup-dark-1280x800.png)        | ![Einstellungen im dunklen Design](chrome/screenshots/de/04-settings-dark-1280x800.png) |

Weitere dunkle Browser-Aufnahmen: [Popup dunkel](docs/popup-dunkel.png) · [Einstellungen dunkel](docs/einstellungen-dunkel.png) · [DeepL-Bestätigung dunkel](docs/deepl-bestaetigung-dunkel.png) · [About dunkel](docs/about-dunkel.png). Die Screenshots wurden mit einer lokalen Testseite erstellt; `127.0.0.1` ist kein externer Dienst.

## Ohne Store installieren

Die aktuelle Version gibt es als ZIP unter [GitHub Releases](https://github.com/Henning-Rhoden/lesesteg/releases/latest). ZIP entpacken, in `chrome://extensions` oder `edge://extensions` den Entwicklermodus aktivieren und den Ordner mit `manifest.json` laden. Die ausführliche Anleitung steht in [INSTALL.md](INSTALL.md).

## Funktionen

- **Im Kontext übersetzen:** Hover-Badge, Ausgabe unter dem Original oder Ersetzen-Modus mit Wiederherstellung.
- **Markierte Texte:** Auswahl-Popover ab 24 Zeichen, automatische oder manuelle Ausgangssprache; `Alt+T` ist als anpassbares Kürzel vorgesehen. Beim Aufruf per Kürzel wird die Sprachwahl fokussiert; `Escape` schließt die Auswahlkarte.
- **Lokal zuerst:** Spracherkennung und Übersetzung im Browser, soweit Browser, Gerät und Sprachpaar sie unterstützen. Die lokale Heuristik erkennt auch Schriftsysteme wie Griechisch, Arabisch, Hebräisch, Koreanisch, Devanagari, Thai, Chinesisch und Japanisch.
- **Zielsprachen:** Die feste Zielsprache umfasst auch traditionelles Chinesisch (`zh-Hant`).
- **Deine Regeln:** System- oder feste Zielsprache, Sprachausschlüsse, Block- und Freigabelisten sowie spezifische Domain-Ausnahmen.
- **Dein Stil:** Farbe, Kursiv, Trennlinie und Rahmen; helle und dunkle Systemdarstellung.
- **Zweisprachige Oberfläche:** Deutsch oder Englisch, automatisch nach Browsersprache oder fest gewählt. Die Zielsprache der Übersetzung bleibt davon unabhängig.
- **Optional DeepL:** eigener API-Schlüssel und ausdrückliche Bestätigung jedes Versands in einem eigenen Erweiterungs-Tab. Kosten können entstehen.
- **Über Lesesteg:** Autor, Lizenz und Funktionsübersicht direkt aus Popup und Einstellungen erreichbar.

> Die Website-Demo ist ein festes Beispiel und keine Live-Übersetzung. Die Erweiterung garantiert nicht die Unterstützung aller Websites, Frames und Sprachpaare.

## Installation

1. Das Erweiterungs-ZIP (`Lesesteg-Chrome-Extension.zip` für Chrome oder `Lesesteg-Edge-Extension.zip` für Edge) entpacken. `manifest.json` muss direkt im gewählten Ordner liegen.
2. In Chrome Desktop `chrome://extensions` oder in Microsoft Edge `edge://extensions` öffnen und den **Entwicklermodus** aktivieren.
3. **Entpackte Erweiterung laden** wählen und den entpackten Ordner auswählen.
4. Bereits geöffnete Webseiten neu laden. Im Popup Zielsprache und Anzeige wählen; über das Zahnrad die Einstellungen öffnen.
5. Auf einen längeren fremdsprachigen Absatz zeigen und das Badge anklicken – oder Text markieren. Das vorgesehene Tastenkürzel kann unter `chrome://extensions/shortcuts` beziehungsweise `edge://extensions/shortcuts` angepasst werden.

Beim ersten Installieren öffnet sich zusätzlich eine kurze Erste-Schritte-Seite.

Die integrierte Translator-API setzt ein geeignetes Chrome Desktop ab Version 138 (Microsoft Edge ab Version 148) voraus. Version, Gerät, Speicherplatz, Netzverbindung für Modelldownloads, Website-Policies und Sprachpaar beeinflussen die Verfügbarkeit. Das native Tastenkürzel sollte im eigenen Browserprofil geprüft werden.

## Einstellungen speichern

Änderungen in den Einstellungen werden automatisch bei Änderung gespeichert; Textfelder beim Verlassen. „Aktuelles Feld speichern“ übernimmt ein gerade bearbeitetes Feld. Die Domainlisten im Popup werden dagegen über „Domainlisten speichern“ gesichert. Fehler und Konflikte erscheinen beim betroffenen Feld und als Statusmeldung.

## Domainregeln

Blocklisten und spezifischere Ausnahmen wirken auch auf Subdomains; gleich spezifische Sperren gewinnen. Im Freigabelisten-Modus muss zusätzlich eine Freigabe zutreffen. Beispiel: `example.com` sperren und `news.example.com` als Ausnahme eintragen. `www.example.com` und `example.com` sind unterschiedliche Hostnamen; eine Regel für `example.com` umfasst allerdings weiterhin seine Subdomains. Ungültige Eingaben und gleichzeitige Änderungen derselben Liste werden gemeldet.

**Update von 1.2:** Frühere Versionen entfernten beim Speichern `www.`. Diese Information ist nicht rekonstruierbar; bitte gespeicherte Domainlisten und Ausnahmen prüfen.

## DeepL & Datenschutz

DeepL ist **standardmäßig ausgeschaltet**. Wer den optionalen Fallback nutzen möchte, trägt in den Einstellungen einen eigenen DeepL-API-Schlüssel ein und wählt Free oder Pro. Der Browser fragt die optionale Endpunktberechtigung an. Bei lokalem Fehlschlag öffnet „DeepL-Bestätigung“ einen separaten Erweiterungs-Tab mit Website, Sprachpaar und vollständigem Text. Erst die Bestätigung dort sendet den Text an DeepL. Ein Auftrag ist einmalig und maximal 120 Sekunden gültig. Je nach Vertrag können Kosten entstehen; ein LLM-Fallback ist nicht enthalten.

- Der Schlüssel liegt in `chrome.storage.local`, nicht in der Browser-Synchronisierung, und ist **nicht zusätzlich verschlüsselt**. Profilzugriff entsprechend schützen.
- Ein ausstehender Cloud-Auftrag liegt vorübergehend in `chrome.storage.session`; bei Bestätigung, Abbruch oder Tab-Schließung wird er entfernt. Ablauf verhindert die weitere Nutzung; Bereinigung bei schlafendem Service Worker ist nicht sekundengenau garantiert.
- Einstellungen inklusive Domainlisten können über `chrome.storage.sync` synchronisiert werden. Der Zugriff auf unterstützte Websites ist weitreichend; Domainregeln steuern die Ausführung, widerrufen aber keine Browser-Berechtigungen.
- Der Browser kann Modelle herunterladen. Übersetzungen liegen während der Seitensitzung im Speicher und eingefügte Ausgaben können von der Website wahrgenommen werden. Shadow DOM ist keine Sicherheitsgrenze.
- Eine bereits gesendete DeepL-Anfrage kann nicht zurückgerufen werden. Einzelheiten stehen in [PRIVACY.md](PRIVACY.md).

## Entwickeln & testen

**Voraussetzungen:** Node.js 20.19+ oder 22.12+, npm und für Browserprüfungen ein aktuelles Chrome/Chromium.

> Gebrandetes Google Chrome ignoriert seit Version 137 den Schalter `--load-extension`; die Erweiterung wird dort nicht geladen und der Smoke-Test läuft in einen Timeout. Nutze für die Browserprüfungen [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) oder ein Chromium-Build, etwa aus dem Playwright-Cache unter `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`, und setze `CHROME_PATH` entsprechend.

```sh
npm ci
npm run lint
npm run format:check
npm run check:docs
npm run typecheck
npm test
npm run build
```

Der Build erstellt `extension/dist`, das Store-ZIP unter `chrome/Lesesteg-Chrome-Extension.zip`, das Edge-ZIP unter `edge/Lesesteg-Edge-Extension.zip`, den Website-Download unter `public/downloads/`, die Landingpage in `dist/` und synchronisiert den Deploy-Snapshot nach `website-ready/`. Die Nachbearbeitung des Erweiterungs-Builds prüft danach alle Manifest-Verweise auf vorhandene Dateien. Die Website nutzt relative Pfade und läuft am Ursprungspfad, in einem Unterordner oder direkt aus `dist/index.html`. `npm run build:website` allein setzt voraus, dass `public/downloads/Lesesteg-Chrome-Extension.zip` bereits existiert; der vollständige Build ist `npm run build`.

Falls npm den esbuild-Postinstall blockiert: `npm install-scripts approve esbuild` oder einmalig `node node_modules/esbuild/install.js`.

Die CI unter `.github/workflows/ci.yml` prüft Linting, Formatierung, Typen, Tests, Build und lokale Doku-Links. Ein zweiter Job lädt Chrome for Testing (Playwright-Chromium) und führt alle vier Browser-Suiten aus.

```sh
# Browserpfad für die eigene Umgebung setzen
CHROME_PATH=/pfad/zu/chrome npm run test:browser
CHROME_PATH=/pfad/zu/chrome npm run test:browser:regression
CHROME_PATH=/pfad/zu/chrome npm run test:browser:audit
CHROME_PATH=/pfad/zu/chrome npm run test:browser:gui
CHROME_PATH=/pfad/zu/chrome npm run screenshots
CHROME_PATH=/pfad/zu/chrome npm run chrome:assets
```

`npm run chrome:assets` erzeugt die Store-Grafiken und kopiert sie zusätzlich nach `edge/`. Die Browser-Regressionen simulieren KI- und DeepL-Netzwerkaufrufe; sie belegen keine erfolgreiche echte Modell- oder DeepL-Übersetzung. Screenshot-Dateien werden nach `docs/` geschrieben. Der genaue Prüfstand und offene manuelle Tests stehen in [TEST_RESULTS.md](TEST_RESULTS.md).

## Projektstruktur

```text
extension/        Chrome- und Edge-Erweiterung und ihre Oberflächen
docs/             Browser-Screenshots
chrome/           Store-ZIP, Screenshots, Promo-Tile und Listing-Texte
edge/             Edge-Add-ons-Paket, Screenshots und Listing-Texte
privacy-pages/    Eigenständiges GitHub-Pages-Projekt der Datenschutzseite
src/              Landingpage
public/           Website-Assets und Download
scripts/          Build-, Browser-, Screenshot- und Prüfskripte
tests/            Automatisierte Tests
website-ready/    Generierter Deploy-Snapshot der Website
.github/          CI-Workflow
README.en.md      Englische Dokumentation
ABOUT.md          Projekt- und Funktionsübersicht
PRIVACY.md        Technische Datenschutzinformation
CHANGELOG.md      Änderungsverlauf
TEST_RESULTS.md   Prüfstand und offene manuelle Tests
License.md        Vollständiger Lizenztext
```

## Autor & Lizenz

Entwickelt von **Henning Rhoden (Henne)**. Lesesteg steht unter der **GNU General Public License, Version 3 (GPL-3.0-only)**; der vollständige Text steht in [License.md](License.md). Für Fremdkomponenten und Bildmaterial können eigene Rechte gelten. Das Hero-Bild ist KI-generiert; die Nutzungsbedingungen des erzeugenden Dienstes sind zu beachten. Die Datenschutzerklärung steht unter [PRIVACY.md](PRIVACY.md).
