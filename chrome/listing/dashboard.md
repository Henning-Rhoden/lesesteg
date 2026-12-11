# Dashboard-Antworten

Diese Texte gehören in die Felder des Chrome-Web-Store-Dashboards, nicht in die Beschreibung.

## Kategorie und Sprachen

- Kategorie: **Produktivität → Tools** (alternativ „Tools“)
- Standardsprache: **Deutsch**
- Weitere Sprache: **Englisch**
- Sichtbarkeit: öffentlich, kostenlos

## Single Purpose

**Deutsch:** Fremdsprachige Texte auf Webseiten auf ausdrückliche Nutzeraktion übersetzen – lokal, soweit Chrome dies unterstützt, mit optionalem, ausdrücklich bestätigtem DeepL-Fallback.

**Englisch:** Translate foreign-language text on webpages on explicit user action – locally where Chrome supports it, with an optional, explicitly confirmed DeepL fallback.

## Begründung der Berechtigungen

### `storage`

**Deutsch:** Speichert Einstellungen, Domainlisten und den optionalen DeepL-Schlüssel. Einstellungen können über Chrome Sync synchronisiert werden; der Schlüssel bleibt lokal.

**Englisch:** Stores settings, domain lists and the optional DeepL key. Settings may sync through Chrome Sync; the key stays local.

### Host-Zugriff `<all_urls>` (Content Script)

**Deutsch:** Die Erweiterung muss auf der Seite arbeiten, die der Nutzer gerade liest. Ohne Zugriff auf die besuchte Seite kann sie fremdsprachige Absätze nicht erkennen oder Übersetzungen einfügen. Domainregeln und der globale Schalter begrenzen die Aktivität; es werden keine Seiteninhalte an den Entwickler gesendet.

**Englisch:** The extension must work on the page the user is reading. Without access to the visited page it cannot detect foreign-language paragraphs or insert translations. Domain rules and the global switch limit activity; no page content is sent to the developer.

### Optionale Host-Berechtigungen für DeepL

**Deutsch:** `https://api-free.deepl.com/*` und `https://api.deepl.com/*` werden erst angefragt, wenn der Nutzer den DeepL-Fallback ausdrücklich aktiviert. Sie dienen ausschließlich dem bestätigten Übersetzungsversand.

**Englisch:** `https://api-free.deepl.com/*` and `https://api.deepl.com/*` are requested only when the user explicitly enables the DeepL fallback. They are used solely for the confirmed translation transfer.

## Datennutzung

- **Website content:** Ja. Seiten- und Auswahltext wird lokal verarbeitet. Eine Übertragung an DeepL erfolgt ausschließlich nach ausdrücklicher Bestätigung im separaten Erweiterungstab.
- **Authentication information:** Ja. Der DeepL-API-Schlüssel wird lokal gespeichert und bei einem bestätigten Versand als Authentifizierungsheader an DeepL gesendet.
- **Personally identifiable information:** Nein durch den Entwickler. Es gibt kein Konto und keine Erhebung durch den Entwickler; Texte können solche Angaben enthalten und werden nur lokal oder nach Bestätigung an DeepL verarbeitet.
- **Health, financial and payment information:** Nein.
- **Personal communications:** Nein durch den Entwickler. Der Nutzer kann private Nachrichten selbst zur Übersetzung auswählen; eine Übertragung erfolgt nur nach Bestätigung an DeepL.
- **Location, web history, user activity:** Nein. Keine Telemetrie, keine Verlaufsaufzeichnung, keine Auswertung des Leseverhaltens.
- **Sale of data:** Nein.
- **Use for unrelated purposes:** Nein.
- **Creditworthiness or lending:** Nein.

## Weitere Angaben

- **Remote code:** Nein. Der gesamte Erweiterungscode ist im Paket enthalten. Chrome lädt Sprachmodelle im Rahmen seiner eigenen APIs; die Erweiterung führt keinen externen Code aus.
- **Datenschutzerklärung:** https://rhodenhenning-commits.github.io/lesesteg-privacy/ – eigenständiges GitHub-Pages-Projekt; die Seite liegt zusätzlich unter `public/privacy.html` und `privacy-pages/index.html`.
- **Support-E-Mail:** rhodenhenning@gmail.com
- **Screenshots:** `01-inline-dark`, `02-selection-dark`, `03-popup-dark`, `04-settings-dark` – alle im Dark Mode, 1280 × 800.
- **Support-URL:** https://github.com/rhodenhenning-commits/lesesteg/issues
- **Homepage:** https://github.com/rhodenhenning-commits/lesesteg
- **Quellcode:** https://github.com/rhodenhenning-commits/lesesteg (GPL-3.0)
