import "./confirm.css";
import { localizeError, type ErrorPayload } from "./shared/errors";
import { applyDocumentLocale, t, type Locale } from "./shared/i18n";
import { storedInterfaceLanguage } from "./shared/locale";

const id = location.hash.slice(1);
const status = document.querySelector<HTMLElement>("#status")!;
const confirm = document.querySelector<HTMLButtonElement>("#confirm")!;
const cancel = document.querySelector<HTMLButtonElement>("#cancel")!;
const site = document.querySelector<HTMLElement>("#site")!;
const languages = document.querySelector<HTMLElement>("#languages")!;
const text = document.querySelector<HTMLElement>("#text")!;
let locale: Locale = "en";
let completed = false;

async function review(attempt = 0): Promise<void> {
  try {
    const result = (await chrome.runtime.sendMessage({ type: "DEEPL_REVIEW", id })) as {
      job?: { text: string; source: string; target: string; sourceUrl: string };
    } & ErrorPayload;
    if (!result.job) {
      if (attempt < 10 && result.errorCode === "errorJobPending") {
        window.setTimeout(() => void review(attempt + 1), 100);
        return;
      }
      throw new Error(localizeError(locale, result));
    }
    site.textContent = t(locale, "confirmSite", { site: new URL(result.job.sourceUrl).hostname });
    languages.textContent = t(locale, "confirmLanguages", {
      source: result.job.source,
      target: result.job.target,
    });
    text.textContent = result.job.text;
    status.textContent = t(locale, "confirmStatusReview");
    confirm.disabled = false;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : t(locale, "confirmLoadFailed");
  }
}

confirm.addEventListener("click", (event) => {
  if (!event.isTrusted || completed) return;
  completed = true;
  confirm.disabled = true;
  cancel.disabled = true;
  status.textContent = t(locale, "confirmSending");
  void chrome.runtime
    .sendMessage({ type: "DEEPL_CONFIRM", id })
    .then((result: { ok?: boolean } & ErrorPayload) => {
      if (result.error || result.errorCode) throw new Error(localizeError(locale, result));
      status.textContent = t(locale, "confirmDone");
      window.close();
    })
    .catch((error: unknown) => {
      status.textContent = error instanceof Error ? error.message : t(locale, "confirmRequestFailed");
      cancel.disabled = false;
    });
});

cancel.addEventListener("click", (event) => {
  if (!event.isTrusted) return;
  if (completed) {
    window.close();
    return;
  }
  completed = true;
  confirm.disabled = true;
  cancel.disabled = true;
  void chrome.runtime.sendMessage({ type: "DEEPL_CANCEL", id }).finally(() => window.close());
});

async function initialize(): Promise<void> {
  locale = await storedInterfaceLanguage();
  applyDocumentLocale(locale);
  document.title = t(locale, "confirmPageTitle");
  status.textContent = t(locale, "confirmStatusLoading");
  await review();
}
void initialize();
