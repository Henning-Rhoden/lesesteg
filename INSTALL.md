# Lesesteg ohne Chrome Web Store installieren

Diese Anleitung gilt für das ZIP aus den [GitHub Releases](https://github.com/rhodenhenning-commits/lesesteg/releases/latest). Die Erweiterung wird dabei als entpackte Erweiterung geladen; es gibt keine automatischen Updates.

## Voraussetzungen

- **Chrome Desktop 138+** für die lokalen Sprachmodelle.
- **Microsoft Edge 148+** für die lokalen Sprachmodelle; Edge unterstützt Translator und Language Detector seit Version 148.
- Der optionale DeepL-Fallback funktioniert auch mit älteren Chromium-Versionen ab Chrome/Edge 103.
- Ein Ordner, in dem die entpackten Dateien bleiben. Der Ordner darf nach dem Laden nicht verschoben oder gelöscht werden.

## Installation in Chrome

1. `Lesesteg-Chrome-Extension.zip` aus dem neuesten Release herunterladen.
2. ZIP in einen dauerhaften Ordner entpacken. Im Ordner muss direkt `manifest.json` liegen.
3. `chrome://extensions` öffnen.
4. Oben rechts **Entwicklermodus** aktivieren.
5. **Entpackte Erweiterung laden** wählen und den Ordner mit `manifest.json` auswählen.
6. Lesesteg anpinnen, das Popup öffnen und die Zielsprache wählen.

## Installation in Microsoft Edge

1. ZIP wie oben herunterladen und entpacken.
2. `edge://extensions` öffnen.
3. **Entwicklermodus** aktivieren.
4. **Entpackte Erweiterung laden** wählen und den Ordner mit `manifest.json` auswählen.
5. Lesesteg anpinnen und die Zielsprache wählen.

## Updates

Ein neues Release-ZIP herunterladen, den bisherigen Ordner ersetzen und die Erweiterung auf der Erweiterungsseite neu laden. Wenn der Ordnerpfad gleich bleibt, bleiben die Einstellungen in der Regel erhalten. Vor größeren Updates ein Backup des Browserprofils ist sinnvoll.

## Grenzen dieser Installationsart

- Keine automatischen Updates und keine Store-Review.
- Chrome und Edge können beim Laden entpackter Erweiterungen warnen.
- Die lokalen Modelle werden vom Browser verwaltet und müssen gegebenenfalls erst heruntergeladen werden.
- Die Erweiterung benötigt Zugriff auf Webseiten, um Text zu erkennen und Übersetzungen einzublenden. Details stehen in der [Datenschutzerklärung](https://rhodenhenning-commits.github.io/lesesteg-privacy/).

## English

This guide covers the ZIP from the [GitHub releases](https://github.com/rhodenhenning-commits/lesesteg/releases/latest). The extension is loaded unpacked; there are no automatic updates.

### Requirements

- **Chrome Desktop 138+** for the local language models.
- **Microsoft Edge 148+** for the local language models; Edge supports Translator and Language Detector from version 148.
- The optional DeepL fallback works on older Chromium versions from Chrome/Edge 103.
- A permanent folder for the unpacked files. Do not move or delete it after loading.

### Install in Chrome

1. Download `Lesesteg-Chrome-Extension.zip` from the latest release.
2. Extract it into a permanent folder. `manifest.json` must be directly inside that folder.
3. Open `chrome://extensions`.
4. Enable **Developer mode** in the top right.
5. Choose **Load unpacked** and select the folder containing `manifest.json`.
6. Pin Lesesteg, open the popup and choose your target language.

### Install in Microsoft Edge

1. Download and extract the ZIP as above.
2. Open `edge://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the folder containing `manifest.json`.
5. Pin Lesesteg and choose your target language.

### Updates and limits

Download a new release ZIP, replace the existing folder and reload the extension on the extensions page. Keeping the same folder path usually preserves settings. This installation method has no automatic updates or store review, and the browser may show a warning when loading unpacked extensions. See the [privacy policy](https://rhodenhenning-commits.github.io/lesesteg-privacy/) for data handling.
