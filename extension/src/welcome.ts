import "./welcome.css";
import { applyDocumentLocale, t } from "./shared/i18n";
import { storedInterfaceLanguage } from "./shared/locale";

void storedInterfaceLanguage().then((locale) => {
  applyDocumentLocale(locale);
  document.title = t(locale, "welcomePageTitle");
});

document.querySelector<HTMLButtonElement>("#start")!.addEventListener("click", () => window.close());
