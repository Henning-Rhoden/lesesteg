(() => {
  const STORAGE_KEY = "lesesteg-language";
  const messages = {
    en: {
      aboutPageTitle: "About Lesesteg and privacy",
      languageLabel: "Language",
      languageAuto: "Automatic",
      languageGerman: "German",
      languageEnglish: "English",
      aboutBack: "← Home",
      aboutEyebrow: "ABOUT LESESTEG",
      aboutHeroTitle1: "Understand language.",
      aboutHeroTitle2: "Stay in the reading flow.",
      aboutHeroIntro: "A restrained translation aid right where you read.",
      aboutAuthorKicker: "AUTHOR & DEVELOPER",
      aboutAuthorRole: "Lesesteg · Browser extension",
      aboutLicenseKicker: "LICENSE",
      aboutLicenseLink: "Full license text",
      aboutFeaturesTitle: "Features",
      aboutFeature1: "Hover badge, inline/replace mode and selected text.",
      aboutFeature2: "Browser language models where available; optional heuristic and manual source language.",
      aboutFeature3: "Target language, excluded languages, domain lists and display style.",
      aboutFeature4: "Optional DeepL fallback with your own key and confirmation per text; charges possible.",
      aboutPrivacyTitle: "Privacy and limits",
      aboutPrivacyText:
        "Browser models work locally by default where available. DeepL is disabled initially; after activation every transfer is confirmed in a separate extension tab. DeepL receives the text and language codes. The key stays local to the browser profile and is not additionally encrypted. Pending confirmation requests are held temporarily in the extension's browser session storage.",
      aboutDemoNote:
        "The website demo is a fixed example, not a live translation. Availability depends on browser, device, language pair and website.",
      aboutPolicyTitle: "Full privacy policy",
      aboutPolicyText:
        "All details about local processing, browser sync, the optional DeepL transfer, the website and your rights.",
      aboutPolicyLink: "Open privacy policy",
      aboutFooter: "© 2026 Henning Rhoden (Henne) · Lesesteg",
    },
    de: {
      aboutPageTitle: "Über Lesesteg und Datenschutz",
      languageLabel: "Sprache",
      languageAuto: "Automatisch",
      languageGerman: "Deutsch",
      languageEnglish: "Englisch",
      aboutBack: "← Zur Startseite",
      aboutEyebrow: "ÜBER LESESTEG",
      aboutHeroTitle1: "Sprache verstehen.",
      aboutHeroTitle2: "Im Lesefluss bleiben.",
      aboutHeroIntro: "Eine zurückhaltende Übersetzungshilfe direkt dort, wo du liest.",
      aboutAuthorKicker: "AUTOR & ENTWICKLER",
      aboutAuthorRole: "Lesesteg · Browser-Erweiterung",
      aboutLicenseKicker: "LIZENZ",
      aboutLicenseLink: "Vollständiger Lizenztext",
      aboutFeaturesTitle: "Funktionen",
      aboutFeature1: "Hover-Badge, Inline-/Ersetzen-Modus und markierte Textauswahl.",
      aboutFeature2: "Browser-Sprachmodelle, soweit verfügbar; optionale Heuristik und manuelle Ausgangssprache.",
      aboutFeature3: "Zielsprache, Sprachausschlüsse, Domainlisten und Darstellungsstil.",
      aboutFeature4: "Optionaler DeepL-Fallback mit eigenem Schlüssel und Bestätigung je Text; Kosten möglich.",
      aboutPrivacyTitle: "Datenschutz und Grenzen",
      aboutPrivacyText:
        "Browser-Modelle arbeiten, soweit verfügbar, standardmäßig lokal. DeepL ist zunächst deaktiviert; nach Aktivierung wird jeder Versand in einem eigenen Erweiterungs-Tab bestätigt. DeepL erhält den Text und Sprachcodes. Der Schlüssel liegt lokal im Browserprofil und ist nicht zusätzlich verschlüsselt. Für die Bestätigung wird der Auftrag vorübergehend im Browser-Sitzungsspeicher der Erweiterung gehalten.",
      aboutDemoNote:
        "Die Website-Demo zeigt ein festes Beispiel, keine Live-Übersetzung. Verfügbarkeit hängt von Browser, Gerät, Sprachpaar und Website ab.",
      aboutPolicyTitle: "Vollständige Datenschutzerklärung",
      aboutPolicyText:
        "Alle Details zu lokaler Verarbeitung, Browser-Synchronisierung, dem optionalen DeepL-Versand, der Website und deinen Rechten.",
      aboutPolicyLink: "Datenschutzerklärung öffnen",
      aboutFooter: "© 2026 Henning Rhoden (Henne) · Lesesteg",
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
