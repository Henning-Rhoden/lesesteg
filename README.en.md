# Lesesteg

### Understand more. Stay in your reading flow.

Lesesteg is a browser extension for Chrome and Microsoft Edge that translates text directly on webpages. It combines a calm, polished interface with the browser's local language models, configurable rules, and an optional DeepL fallback.

**Author & developer:** Henning Rhoden (Henne)  
**Version:** 1.7.0 · **License:** [GNU GPLv3](License.md) · **Interface languages:** German and English

[Deutsche Dokumentation](README.md) · [About the project](ABOUT.md) · [Privacy details](PRIVACY.md) · [Test results](TEST_RESULTS.md)

---

## A closer look

|                                  Inline translation                                   |                                    Selection card                                    |
| :-----------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------: |
| ![Inline translation in dark mode](chrome/screenshots/en/01-inline-dark-1280x800.png) | ![Selection card in dark mode](chrome/screenshots/en/02-selection-dark-1280x800.png) |
|                                       **Popup**                                       |                                     **Settings**                                     |
|        ![Popup in dark mode](chrome/screenshots/en/03-popup-dark-1280x800.png)        |    ![Settings in dark mode](chrome/screenshots/en/04-settings-dark-1280x800.png)     |

More dark browser screenshots: [dark popup](docs/popup-dunkel.png) · [dark settings](docs/einstellungen-dunkel.png) · [dark DeepL confirmation](docs/deepl-bestaetigung-dunkel.png) · [dark about](docs/about-dunkel.png). Screenshots use a local test page; `127.0.0.1` is not an external service.

## Install without the store

The current version is available as a ZIP from [GitHub releases](https://github.com/Henning-Rhoden/lesesteg/releases/latest). Extract it, enable developer mode at `chrome://extensions` or `edge://extensions`, and load the folder containing `manifest.json`. See [INSTALL.md](INSTALL.md) for the full guide.

## Features

- **Translate in context:** hover badge, translation below the original, or replace mode with restoration.
- **Selected text:** selection popover for texts of at least 24 characters, automatic or manual source language; `Alt+T` is the suggested customizable shortcut. When opened through the shortcut, the language selector receives focus; `Escape` closes the selection card.
- **Local first:** Language detection and translation in the browser where supported by the browser, device and language pair. The local heuristic also recognises writing systems such as Greek, Arabic, Hebrew, Korean, Devanagari, Thai, Chinese and Japanese.
- **Target languages:** The fixed target language also includes traditional Chinese (`zh-Hant`).
- **Your rules:** system or fixed target language, excluded languages, block and allow lists, and more-specific domain exceptions.
- **Your style:** text color, italics, divider and frame, with light and dark system appearance.
- **Bilingual interface:** German or English, automatically from the browser language or fixed in settings. The translation target language remains independent.
- **Optional DeepL:** bring your own API key and confirm each transfer in a separate extension tab. Charges may apply.
- **About Lesesteg:** author, license and feature overview available from the popup and settings.

> The website demo uses a fixed example; it is not a live translation. The extension cannot guarantee support for all websites, frames or language pairs.

## Installation

1. Extract the ZIP (`Lesesteg-Chrome-Extension.zip` for Chrome or `Lesesteg-Edge-Extension.zip` for Edge). The chosen directory must contain `manifest.json` at its root.
2. Open `chrome://extensions` in desktop Chrome or `edge://extensions` in Microsoft Edge and enable **Developer mode**.
3. Choose **Load unpacked** and select the extracted directory.
4. Reload already-open webpages. Select the target language and display mode in the popup; open settings via the gear icon.
5. Hover over a longer foreign-language paragraph and click the badge, or select text. The suggested shortcut can be changed at `chrome://extensions/shortcuts` or `edge://extensions/shortcuts`.

On first install, a short getting-started page opens as well.

The built-in Translator API requires a suitable desktop Chrome version 138 or later, or Microsoft Edge version 148 or later. Availability still depends on version, device, storage, network access for model downloads, website policies and language pair. Test the native shortcut in your own browser profile.

## Saving settings

Settings are saved automatically on change; text fields are saved when they lose focus. The “Save current field” button applies a field being edited. Domain lists in the popup are saved separately using “Save domain lists”. Errors and conflicts are shown beside the affected field and in the status message.

## Domain rules

Block rules and more-specific exceptions include subdomains; equally specific blocks take precedence. Allowlist mode also requires a matching allow rule. For example, block `example.com` and add an exception for `news.example.com`. `www.example.com` and `example.com` are distinct hosts, although a rule for `example.com` still covers its subdomains. Invalid entries and conflicting edits to the same list are reported.

**Upgrading from 1.2:** Older versions removed `www.` when saving. That information cannot be reconstructed automatically, so review existing domain lists and exceptions.

## DeepL & privacy

DeepL is **disabled by default**. To use the optional fallback, enter your own DeepL API key in settings and choose Free or Pro. The browser requests optional access to the selected endpoint. If local translation fails, the DeepL confirmation action opens a separate extension tab showing the website, language pair and full text. Only confirmation there sends the text to DeepL. Each request is single-use and valid for up to 120 seconds. Charges may apply under your plan; there is no LLM fallback.

- The key is stored in `chrome.storage.local`, not through browser sync, and is **not additionally encrypted**. Protect access to the browser profile.
- Pending cloud requests are temporarily stored in trusted `chrome.storage.session`; they are removed on confirmation, cancellation or tab closure. Expired requests cannot be used; exact-timing cleanup is not guaranteed while the service worker sleeps.
- Settings, including domain lists, may sync via `chrome.storage.sync`. The extension requires broad access to supported websites; domain rules control execution but do not revoke browser permissions.
- The browser may download models. Translations are cached for the page session, and injected output may be visible to the website. Shadow DOM is not a security boundary.
- A DeepL request that has already been sent cannot be recalled. See [PRIVACY.md](PRIVACY.md) for technical details in German.

## Development & tests

**Requirements:** Node.js 20.19+ or 22.12+, npm, and recent Chrome/Chromium for browser tests.

> Branded Google Chrome has ignored the `--load-extension` switch since version 137; the extension is not loaded there and the smoke test times out. Use [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) or a Chromium build, for example from the Playwright cache at `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`, and point `CHROME_PATH` at it.

```sh
npm ci
npm run lint
npm run format:check
npm run check:docs
npm run typecheck
npm test
npm run build
```

The build generates `extension/dist`, the store ZIP at `chrome/Lesesteg-Chrome-Extension.zip`, the Edge ZIP at `edge/Lesesteg-Edge-Extension.zip`, the website download in `public/downloads/`, the landing page in `dist/`, and syncs the deploy snapshot to `website-ready/`. The website uses relative paths and works at the origin root, in a subdirectory, or directly from `dist/index.html`. Running `npm run build:website` alone requires `public/downloads/Lesesteg-Chrome-Extension.zip` to exist already; `npm run build` is the full build.

If npm blocks esbuild's postinstall: `npm install-scripts approve esbuild`, or run `node node_modules/esbuild/install.js` once.

CI in `.github/workflows/ci.yml` checks linting, formatting, types, tests, build and local documentation links. A second job downloads Chrome for Testing (Playwright Chromium) and runs all four browser suites.

```sh
# Set the browser path for your environment
CHROME_PATH=/path/to/chrome npm run test:browser
CHROME_PATH=/path/to/chrome npm run test:browser:regression
CHROME_PATH=/path/to/chrome npm run test:browser:audit
CHROME_PATH=/path/to/chrome npm run test:browser:gui
CHROME_PATH=/path/to/chrome npm run screenshots
CHROME_PATH=/path/to/chrome npm run chrome:assets
```

`npm run chrome:assets` generates the store graphics and copies them to `edge/` as well. Browser regressions mock AI and DeepL network calls; they do not prove successful real model or DeepL translations. Screenshots are written to `docs/`. See [TEST_RESULTS.md](TEST_RESULTS.md) for the exact test scope and remaining manual checks.

## Project structure

```text
extension/        Chrome and Edge extension and its interfaces
docs/             Browser screenshots
chrome/           Store ZIP, screenshots, promo tile and listing copy
edge/             Edge Add-ons package, screenshots and listing copy
privacy-pages/    Standalone GitHub Pages privacy site
src/              Landing page
public/           Website assets and download
scripts/          Build, browser, screenshot and check scripts
tests/            Automated tests
website-ready/    Generated deploy snapshot of the website
.github/          CI workflow
README.md         German documentation
ABOUT.md          Project and feature overview
PRIVACY.md        Technical privacy information
CHANGELOG.md      Change history
TEST_RESULTS.md   Test scope and remaining manual checks
License.md        Full license text
```

## Author & license

Developed by **Henning Rhoden (Henne)**. Lesesteg is released under the **GNU General Public License, version 3 (GPL-3.0-only)**; see [License.md](License.md) for the full text. Third-party components and image assets may carry their own rights. The hero image is AI-generated; the generating service's terms apply. The privacy notice is available in [PRIVACY.md](PRIVACY.md).
