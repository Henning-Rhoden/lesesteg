import "./confirm.css";
const id = location.hash.slice(1);
const status = document.querySelector<HTMLElement>("#status")!;
const confirm = document.querySelector<HTMLButtonElement>("#confirm")!;
const cancel = document.querySelector<HTMLButtonElement>("#cancel")!;
let completed = false;
async function review(attempt = 0): Promise<void> {
  try {
    const result = (await chrome.runtime.sendMessage({ type: "DEEPL_REVIEW", id })) as {
      job?: { text: string; source: string; target: string; sourceUrl: string };
      error?: string;
    };
    if (!result.job) {
      if (attempt < 10 && result.error?.includes("vorbereitet")) {
        window.setTimeout(() => void review(attempt + 1), 100);
        return;
      }
      throw new Error(result.error || "Auftrag nicht verfügbar.");
    }
    document.querySelector<HTMLElement>("#site")!.textContent = `Website: ${new URL(result.job.sourceUrl).hostname}`;
    document.querySelector<HTMLElement>("#languages")!.textContent = `${result.job.source} → ${result.job.target}`;
    document.querySelector<HTMLElement>("#text")!.textContent = result.job.text;
    status.textContent = "Bitte prüfe den vollständigen Text und bestätige den Versand.";
    confirm.disabled = false;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Auftrag konnte nicht geladen werden.";
  }
}
confirm.addEventListener("click", (event) => {
  if (!event.isTrusted || completed) return;
  completed = true;
  confirm.disabled = true;
  cancel.disabled = true;
  status.textContent = "Wird an DeepL gesendet …";
  void chrome.runtime
    .sendMessage({ type: "DEEPL_CONFIRM", id })
    .then((result: { ok?: boolean; error?: string }) => {
      if (result.error) throw new Error(result.error);
      status.textContent = "Übersetzung abgeschlossen. Du kannst diesen Tab schließen.";
      window.close();
    })
    .catch((error: unknown) => {
      status.textContent = error instanceof Error ? error.message : "DeepL-Anfrage fehlgeschlagen.";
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
void review();
