import type { Settings, SettingsPatch } from "./settings";
import type { ErrorPayload } from "./errors";

export type GetSettingsRequest = { type: "GET_SETTINGS" };
export type PatchSettingsRequest = { type: "PATCH_SETTINGS"; patch: SettingsPatch; expected?: Partial<Settings> };
export type ToggleSiteRequest = { type: "TOGGLE_SITE"; hostname: string };
export type DeeplPrepareRequest = {
  type: "DEEPL_PREPARE";
  id: string;
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
};
export type DeeplReviewRequest = { type: "DEEPL_REVIEW"; id: string };
export type DeeplConfirmRequest = { type: "DEEPL_CONFIRM"; id: string };
export type DeeplCancelRequest = { type: "DEEPL_CANCEL"; id: string };

export type DeeplJobCheckRequest = { type: "DEEPL_JOB_CHECK"; id: string };
export type DeeplJobResultMessage = { type: "DEEPL_JOB_RESULT"; id: string; text?: string } & ErrorPayload;
export type SelectionShortcutMessage = { type: "SELECTION_SHORTCUT" };
export type GetHostRequest = { type: "GET_HOST" };

export type ExtensionRequest =
  | GetSettingsRequest
  | PatchSettingsRequest
  | ToggleSiteRequest
  | DeeplPrepareRequest
  | DeeplReviewRequest
  | DeeplConfirmRequest
  | DeeplCancelRequest;

/** Messages sent from the service worker to a content script. */
export type ContentMessage = DeeplJobCheckRequest | DeeplJobResultMessage | SelectionShortcutMessage | GetHostRequest;

export type DeeplJobInfo = { text: string; source: string; target: string; sourceUrl: string };

export type GetSettingsResponse = { settings: Settings; uiLanguage: string } & ErrorPayload;
export type PatchSettingsResponse = { settings?: Settings } & ErrorPayload;
export type DeeplReviewResponse = { job?: DeeplJobInfo; ok?: boolean } & ErrorPayload;
export type DeeplJobCheckResponse = { valid: boolean };
export type GetHostResponse = { hostname: string; ready: boolean };

export function messageType(message: unknown): string | undefined {
  if (!message || typeof message !== "object") return undefined;
  const type = (message as { type?: unknown }).type;
  return typeof type === "string" ? type : undefined;
}
