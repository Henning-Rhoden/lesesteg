# Datenschutzerklärung – Lesesteg

Stand: 16. Dezember 2026 · Fassung 1.1

Die veröffentlichungsfähige, zweisprachige Fassung steht unter [`public/privacy.html`](public/privacy.html). Diese Markdown-Fassung ist die deutsche Quelle.

Lesesteg arbeitet standardmäßig lokal. Die Erweiterung hat kein Konto, keine Telemetrie, keine Werbung und keinen eigenen Server des Entwicklers. Seiteninhalte werden nur dann an DeepL übertragen, wenn du den optionalen Fallback aktivierst und den Versand für den angezeigten Text ausdrücklich bestätigst.

## 1. Verantwortlicher

Verantwortlich für die Verarbeitung personenbezogener Daten im Sinne von Art. 4 Nr. 7 DSGVO ist:

Henning Rhoden
Deutschland
E-Mail: rhodenhenning@gmail.com

Ein Datenschutzbeauftragter ist für dieses Projekt nicht bestellt. Anfragen zum Datenschutz richtest du bitte an die genannte E-Mail-Adresse.

## 2. Geltungsbereich

Diese Erklärung gilt für die Browser-Erweiterung **Lesesteg** für Chrome und Microsoft Edge, die zugehörige Website unter GitHub Pages und die dort bereitgestellten Informationen. Sie gilt nicht für andere Websites, auf denen Lesesteg Übersetzungen einblendet, und nicht für die Dienste von Google, Microsoft oder DeepL. Für diese gelten die jeweiligen Datenschutzbestimmungen.

## 3. Verarbeitung im Überblick

| Bereich                          | Daten                                                                | Empfänger                                                                                        |
| -------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Lokale Erkennung und Übersetzung | Sichtbarer Seitentext, Auswahl, Sprachcodes, temporäre Ergebnisse    | Kein Empfänger außerhalb deines Browsers                                                         |
| Einstellungen                    | Zielsprache, Oberflächensprache, Domainlisten, Darstellung, Schalter | Lokal; bei aktivierter Browser-Synchronisierung zusätzlich Google (Chrome) oder Microsoft (Edge) |
| DeepL-Fallback                   | Text, Sprachcodes, API-Schlüssel, Verbindungsdaten                   | DeepL SE, nur nach ausdrücklicher Bestätigung                                                    |
| Website                          | IP-Adresse, Browserdaten, aufgerufene Seite, Zeitpunkt (Serverlogs)  | GitHub als Hosting-Anbieter                                                                      |
| Kontakt                          | E-Mail-Adresse und Inhalt deiner Nachricht                           | Nur der Verantwortliche                                                                          |

## 4. Einzelheiten

### 4.1 Lokale Erkennung und Übersetzung

Lesesteg liest den sichtbaren Text einer Seite, um fremdsprachige Absätze zu erkennen und auf deine Aktion hin zu übersetzen. Das geschieht standardmäßig mit den im Browser integrierten Sprachmodellen. Nach dem derzeitigen Stand verarbeiten Chrome und Microsoft Edge diese Modelle lokal; der Download der Modelle kann jedoch Verbindungsdaten an Google (Chrome) oder Microsoft (Edge) übertragen. Wir erhalten keine Seiteninhalte, keine Auswahl und keine Übersetzungsergebnisse.

Die Erweiterung speichert keinen Verlauf deiner besuchten Seiten und legt keine Profile an. Temporäre Erkennungs- und Übersetzungscaches bleiben für die Seitensitzung im Arbeitsspeicher. Eingabefelder und Codebereiche werden nach Möglichkeit ausgelassen.

### 4.2 Einstellungen und Browser-Synchronisierung

Zielsprache, Oberflächensprache, Domainlisten, Ausnahmen, Darstellungsoptionen und der Status des DeepL-Fallbacks werden über `chrome.storage.sync` gespeichert. Wenn du die Synchronisierung deines Browsers aktiviert hast (in Chrome mit deinem Google-Konto, in Microsoft Edge mit deinem Microsoft-Konto), kann der jeweilige Anbieter diese Einstellungen synchronisieren. Wir haben keinen Zugriff darauf. Ohne Synchronisierung bleiben die Einstellungen lokal in deinem Browserprofil.

Der DeepL-API-Schlüssel und der Tarif werden ausschließlich in `chrome.storage.local` gespeichert. Sie werden nicht über die Browser-Synchronisierung übertragen und sind nicht zusätzlich verschlüsselt. Der Zugriff ist auf vertrauenswürdige Erweiterungskontexte beschränkt; wer Zugriff auf dein Browserprofil oder dein Gerät hat, kann den Schlüssel grundsätzlich auslesen.

### 4.3 Optionaler DeepL-Fallback

DeepL ist standardmäßig deaktiviert. Wenn du den Fallback aktivierst, öffnet sich vor jeder Übertragung eine eigene Erweiterungsseite. Sie zeigt die Website, den vollständigen Text und das Sprachpaar. Erst wenn du dort ausdrücklich bestätigst, sendet Lesesteg den Text, die Sprachcodes und deinen API-Schlüssel per HTTPS an den von dir gewählten DeepL-Endpunkt (`api-free.deepl.com` oder `api.deepl.com`). Dabei entstehen technisch auch Verbindungsdaten wie IP-Adresse und Zeitpunkt.

Der bestätigte Auftrag wird vorübergehend im sitzungsgebundenen Speicher der Erweiterung gehalten. Er verfällt nach 120 Sekunden und wird bei Bestätigung, Abbruch, Tab-Schließung oder späterer Bereinigung entfernt. Beim Browserende wird der Sitzungsspeicher gelöscht; ein schlafender Service Worker kann eine zeitgenaue Löschung verzögern. Eine bereits an DeepL gesendete Anfrage kann nicht zurückgeholt werden.

DeepL verarbeitet die übermittelten Daten nach seinen eigenen Bedingungen und Datenschutzinformationen. Je nach Tarif können Kosten entstehen. Bitte übersende keine besonderen Kategorien personenbezogener Daten (etwa Gesundheits-, Religions- oder biometrische Daten) an DeepL, wenn du damit nicht einverstanden bist.

### 4.4 Website über GitHub Pages

Die Website wird über GitHub Pages bereitgestellt. Beim Aufruf verarbeitet GitHub technisch notwendige Verbindungsdaten, insbesondere IP-Adresse, Browser- und Betriebssysteminformationen, die aufgerufene Datei und den Zeitpunkt. Diese Daten sind für die Auslieferung und die Sicherheit des Angebots erforderlich. Wir setzen auf der Website keine Analyse-, Werbe- oder Trackingdienste ein und setzen keine eigenen Cookies. Schriftarten und Bilder werden lokal ausgeliefert.

GitHub kann Daten in den USA verarbeiten. Einzelheiten und die aktuellen Garantien für Drittlandtransfers findest du in der Datenschutzerklärung von GitHub.

### 4.5 Kontakt per E-Mail

Wenn du uns per E-Mail kontaktierst, verarbeiten wir deine E-Mail-Adresse und den Inhalt der Nachricht, um die Anfrage zu beantworten. Wir geben diese Daten nicht an Dritte weiter, sofern dies nicht zur Bearbeitung erforderlich ist oder eine gesetzliche Pflicht besteht.

## 5. Rechtsgrundlagen

- **Bereitstellung der Erweiterung und lokale Einstellungen:** Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse, die von dir angeforderte Funktion bereitzustellen). Das Speichern der Einstellungen ist für diese Funktion erforderlich und erfolgt daher nach § 25 Abs. 2 TDDDG ohne Einwilligung.
- **DeepL-Übertragung:** Art. 6 Abs. 1 lit. a DSGVO (Einwilligung durch die ausdrückliche Bestätigung). Du kannst die Einwilligung jederzeit widerrufen, indem du den Versand nicht bestätigst, den Fallback deaktivierst oder den Schlüssel entfernst. Die Rechtmäßigkeit der bis dahin erfolgten Übertragung bleibt unberührt.
- **Kontaktanfragen:** Art. 6 Abs. 1 lit. b DSGVO, wenn die Anfrage mit einer vertraglichen oder vorvertraglichen Beziehung zusammenhängt, sonst Art. 6 Abs. 1 lit. f DSGVO (Bearbeitung von Anfragen).
- **Website-Hosting und Sicherheit:** Art. 6 Abs. 1 lit. f DSGVO (sicherer und stabiler Betrieb der Website).
- **Chrome, Chrome Sync, Chrome-KI-Modelle, Chrome Web Store sowie Microsoft Edge und Microsoft-Konto-Synchronisierung:** Diese Dienste werden von Google beziehungsweise Microsoft als eigenständigen Anbietern betrieben. Die dabei geltenden Rechtsgrundlagen und Einstellungen ergeben sich aus den Bedingungen und Datenschutzinformationen des jeweiligen Anbieters.

## 6. Empfänger und Drittländer

Empfänger personenbezogener Daten können sein:

- **Google Ireland Limited / Google LLC** für Chrome, Chrome Sync, die Chrome-KI-Modelle und den Chrome Web Store. Google verarbeitet diese Daten nach eigenen Datenschutzbestimmungen; wir erhalten daraus keine personenbezogenen Daten.
- **Microsoft (Microsoft Ireland Operations Limited / Microsoft Corporation)** für Microsoft Edge, die Edge-Synchronisierung und die in Edge integrierten Sprachmodelle. Microsoft verarbeitet diese Daten nach eigenen Datenschutzbestimmungen; wir erhalten daraus keine personenbezogenen Daten.
- **GitHub, Inc.** als Hosting-Anbieter der Website. GitHub verarbeitet technische Verbindungsdaten für die Auslieferung und Sicherheit.
- **DeepL SE**, Maarweg 165, 50825 Köln, Deutschland, ausschließlich nach deiner ausdrücklichen Bestätigung eines DeepL-Versands.

Eine Weitergabe zu Werbe- oder Verkaufszwecken findet nicht statt. Google, Microsoft und GitHub können Daten in den USA verarbeiten. Die Anbieter stellen nach ihren eigenen Angaben geeignete Garantien für Drittlandtransfers bereit, etwa das EU-US Data Privacy Framework oder Standardvertragsklauseln. Maßgeblich sind die aktuellen Datenschutzinformationen der jeweiligen Anbieter.

## 7. Speicherdauer

| Daten                                    | Dauer                                                                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Einstellungen, Domainlisten, Darstellung | Bis du sie löschst, die Erweiterung deinstallierst oder den Browserprofile-Speicher entfernst.              |
| DeepL-API-Schlüssel                      | Bis du ihn entfernst oder die Erweiterung deinstallierst; nicht über die Browser-Synchronisierung verteilt. |
| Bestätigungsauftrag für DeepL            | Höchstens 120 Sekunden; vorzeitige Löschung bei Bestätigung, Abbruch, Tab-Schließung oder Bereinigung.      |
| An DeepL übertragene Texte               | Nach den Bedingungen und der Datenschutzerklärung von DeepL.                                                |
| Serverlogs der Website                   | Nach den Vorgaben von GitHub für GitHub Pages.                                                              |
| Kontaktanfragen                          | Bis zur Erledigung der Anfrage, danach Löschung, sofern keine gesetzlichen Aufbewahrungspflichten bestehen. |

Wir erstellen keine eigenen Backups deiner Erweiterungsdaten. Browserprofile können jedoch durch Betriebssystem- oder Browser-Backups kopiert werden; darauf haben wir keinen Einfluss.

## 8. Deine Rechte

Du hast nach der DSGVO insbesondere folgende Rechte:

- Auskunft über die zu deiner Person verarbeiteten Daten (Art. 15 DSGVO),
- Berichtigung unrichtiger Daten (Art. 16 DSGVO),
- Löschung (Art. 17 DSGVO),
- Einschränkung der Verarbeitung (Art. 18 DSGVO),
- Datenübertragbarkeit (Art. 20 DSGVO),
- Widerspruch gegen Verarbeitungen auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO (Art. 21 DSGVO),
- Widerruf einer Einwilligung mit Wirkung für die Zukunft (Art. 7 Abs. 3 DSGVO).

Außerdem kannst du dich bei einer Datenschutzaufsichtsbehörde beschweren (Art. 77 DSGVO), insbesondere bei der Behörde deines gewöhnlichen Aufenthaltsorts oder unseres Sitzes. Eine automatisierte Entscheidungsfindung oder ein Profiling im Sinne von Art. 22 DSGVO findet nicht statt.

## 9. Sicherheit

Die Übertragung an DeepL und der Abruf der Website erfolgen über HTTPS. Der DeepL-Schlüssel liegt unverschlüsselt im lokalen Erweiterungsspeicher; der Schutz hängt daher auch vom Schutz deines Geräts und deines Browserprofils ab. Absolute Sicherheit bei der Übertragung oder Speicherung kann nicht garantiert werden.

## 10. Kinder

Lesesteg richtet sich nicht an Kinder. Wir erheben wissentlich keine personenbezogenen Daten von Kindern und betreiben kein Konto- oder Profilsystem.

## 11. Änderungen

Wir passen diese Erklärung an, wenn sich die Erweiterung, die eingesetzten Dienste oder die rechtlichen Anforderungen ändern. Die jeweils aktuelle Fassung steht auf dieser Seite; das Datum oben nennt den Stand. Wesentliche Änderungen werden zusätzlich an geeigneter Stelle angekündigt.

## 12. Kontakt

Henning Rhoden
Deutschland
E-Mail: rhodenhenning@gmail.com

Weitere Informationen zu den eingesetzten Diensten: [Google](https://policies.google.com/privacy), [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) und [DeepL](https://www.deepl.com/privacy).
