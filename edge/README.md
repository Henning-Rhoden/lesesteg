# Microsoft Edge Add-ons

Unterlagen für die kostenlose Veröffentlichung im Microsoft Edge Add-ons Store.

## Dateien

- `Lesesteg-Edge-Extension.zip` – vom Build erzeugtes Paket; inhaltlich identisch mit dem Chrome-Paket, Edge akzeptiert das ZIP unverändert.
- `screenshots/de/` und `screenshots/en/` – vier dunkle Motive in 1280 × 800.
- `promo-tile-440x280.png` – optionales Promo-Tile.
- `listing/de.md` und `listing/en.md` – Store-Texte.

## Voraussetzungen

- Kostenloses Microsoft-Konto (MSA).
- Kostenlose Registrierung im [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/public/login) für das Edge-Programm. Es gibt keine Registrierungsgebühr.
- Die Erweiterung nutzt die lokalen Translator- und Language-Detector-APIs; Edge unterstützt sie ab Version 148.

## Einreichen

1. Im Partner Center ein neues Edge-Add-on anlegen.
2. `Lesesteg-Edge-Extension.zip` hochladen und die Manifest-Prüfung abwarten.
3. Unter **Store Listings** die Texte aus `listing/de.md` und `listing/en.md` eintragen.
4. Screenshots aus `screenshots/de/` (oder `en/`) in der Reihenfolge 01–04 hochladen; das Promo-Tile ergänzen.
5. Datenschutz-URL eintragen: `https://rhodenhenning-commits.github.io/lesesteg-privacy/`
6. Support-URL: `https://github.com/rhodenhenning-commits/lesesteg/issues`
7. Homepage: `https://github.com/rhodenhenning-commits/lesesteg`
8. Als Entwurf speichern, Validierung prüfen und zur Zertifizierung einreichen.

## Hinweise

- Edge prüft die Erweiterung vor der Veröffentlichung; die Dauer ist nicht garantiert.
- Das ZIP enthält keinen Remote-Code und keine Analyse.
- Die Screenshots verwenden die neutrale Kennzeichnung „Browser“, damit sie für Chrome und Edge passen.
- Die Datenschutzerklärung gilt für beide Stores.
