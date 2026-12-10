(() => {
  const STORAGE_KEY = "lingolens-language";
  const messages = {
    en: {
      aboutPageTitle: "About LingoLens and privacy",
      languageLabel: "Language",
      languageAuto: "Automatic",
      languageGerman: "German",
      languageEnglish: "English",
      aboutBack: "← Home",
      aboutEyebrow: "ABOUT LINGOLENS",
      aboutHeroTitle1: "Understand language.",
      aboutHeroTitle2: "Stay in the reading flow.",
      aboutHeroIntro: "A restrained translation aid right where you read.",
      aboutAuthorKicker: "AUTHOR & DEVELOPER",
      aboutAuthorRole: "LingoLens · Chrome extension",
      aboutLicenseKicker: "LICENSE",
      aboutLicenseLink: "Full license text",
      aboutFeaturesTitle: "Features",
      aboutFeature1: "Hover badge, inline/replace mode and selected text.",
      aboutFeature2: "Chrome language models where available; optional heuristic and manual source language.",
      aboutFeature3: "Target language, excluded languages, domain lists and display style.",
      aboutFeature4: "Optional DeepL fallback with your own key and confirmation per text; charges possible.",
      aboutPrivacyTitle: "Privacy and limits",
      aboutPrivacyText:
        "Chrome models work locally by default where available. DeepL is disabled initially; after activation every transfer is confirmed in a separate extension tab. DeepL receives the text and language codes. The key stays local to the browser profile and is not additionally encrypted. Pending confirmation requests are held temporarily in the extension's browser session storage.",
      aboutDemoNote:
        "The website demo is a fixed example, not a live translation. Availability depends on browser, device, language pair and website.",
      aboutReleaseTitle: "Publication note",
      aboutReleaseText:
        "This technical information is not a complete privacy notice. Operator details and image rights must be checked before public release. The hero image is AI-generated; rights and terms of use must be reviewed.",
      aboutFooter: "© 2026 Henning Rhoden (Henne) · LingoLens",
    },
    de: {
      aboutPageTitle: "Über LingoLens und Datenschutz",
      languageLabel: "Sprache",
      languageAuto: "Automatisch",
      languageGerman: "Deutsch",
      languageEnglish: "Englisch",
      aboutBack: "← Zur Startseite",
      aboutEyebrow: "ÜBER LINGOLENS",
      aboutHeroTitle1: "Sprache verstehen.",
      aboutHeroTitle2: "Im Lesefluss bleiben.",
      aboutHeroIntro: "Eine zurückhaltende Übersetzungshilfe direkt dort, wo du liest.",
      aboutAuthorKicker: "AUTOR & ENTWICKLER",
      aboutAuthorRole: "LingoLens · Chrome-Erweiterung",
      aboutLicenseKicker: "LIZENZ",
      aboutLicenseLink: "Vollständiger Lizenztext",
      aboutFeaturesTitle: "Funktionen",
      aboutFeature1: "Hover-Badge, Inline-/Ersetzen-Modus und markierte Textauswahl.",
      aboutFeature2: "Chrome-Sprachmodelle, soweit verfügbar; optionale Heuristik und manuelle Ausgangssprache.",
      aboutFeature3: "Zielsprache, Sprachausschlüsse, Domainlisten und Darstellungsstil.",
      aboutFeature4: "Optionaler DeepL-Fallback mit eigenem Schlüssel und Bestätigung je Text; Kosten möglich.",
      aboutPrivacyTitle: "Datenschutz und Grenzen",
      aboutPrivacyText:
        "Chrome-Modelle arbeiten, soweit verfügbar, standardmäßig lokal. DeepL ist zunächst deaktiviert; nach Aktivierung wird jeder Versand in einem eigenen Erweiterungs-Tab bestätigt. DeepL erhält den Text und Sprachcodes. Der Schlüssel liegt lokal im Browserprofil und ist nicht zusätzlich verschlüsselt. Für die Bestätigung wird der Auftrag vorübergehend im Browser-Sitzungsspeicher der Erweiterung gehalten.",
      aboutDemoNote:
        "Die Website-Demo zeigt ein festes Beispiel, keine Live-Übersetzung. Verfügbarkeit hängt von Browser, Gerät, Sprachpaar und Website ab.",
      aboutReleaseTitle: "Hinweis zur Veröffentlichung",
      aboutReleaseText:
        "Diese technische Information ersetzt keine vollständige Datenschutzerklärung. Rechtlich nötige Betreiberangaben und Bildrechte müssen vor öffentlicher Veröffentlichung geprüft werden. Das Hero-Bild ist KI-generiert; Rechte und Nutzungsbedingungen sind zu prüfen.",
      aboutFooter: "© 2026 Henning Rhoden (Henne) · LingoLens",
    },
  };

  function readSetting() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === "de" || value === "en" || value === "auto" ? value : "auto";
    } catch {
      return "auto";
    }
  }

  function browserLocale() {
    return /^de(?:[-_]|$)/i.test(navigator.language) ? "de" : "en";
  }

  let currentSetting = readSetting();

  function apply() {
    const setting = currentSetting;
    const locale = setting === "de" || setting === "en" ? setting : browserLocale();
    const t = (key) => messages[locale][key] ?? messages.en[key] ?? key;
    document.documentElement.lang = locale;
    document.title = t("aboutPageTitle");
    const select = document.querySelector("#language-select");
    if (select) {
      select.value = setting;
      select.setAttribute("aria-label", t("languageLabel"));
    }
    for (const element of document.querySelectorAll("[data-i18n]")) {
      element.textContent = t(element.dataset.i18n);
    }
  }

  document.querySelector("#language-select")?.addEventListener("change", (event) => {
    currentSetting = event.target.value;
    try {
      localStorage.setItem(STORAGE_KEY, currentSetting);
    } catch {
      /* In-memory application still works. */
    }
    apply();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    currentSetting = readSetting();
    apply();
  });

  apply();
})();
