import { t, type Locale } from "./i18n";
import { isMessageKey, MESSAGES, type MessageKey } from "./messages";

export interface ErrorPayload {
  error?: string;
  errorCode?: string;
  errorParams?: Record<string, string | number>;
}

export class UiError extends Error {
  readonly code: MessageKey;
  readonly params?: Record<string, string | number>;

  constructor(code: MessageKey, params?: Record<string, string | number>) {
    super(MESSAGES.en[code]);
    this.name = "UiError";
    this.code = code;
    this.params = params;
  }
}

export function errorPayload(error: unknown, fallback?: MessageKey): ErrorPayload {
  if (error instanceof UiError) return { error: error.message, errorCode: error.code, errorParams: error.params };
  return {
    error: error instanceof Error ? error.message : MESSAGES.en.errorUnknown,
    ...(fallback ? { errorCode: fallback } : {}),
  };
}

export function localizeError(locale: Locale, payload: ErrorPayload): string {
  if (payload.errorCode && isMessageKey(payload.errorCode)) {
    return t(locale, payload.errorCode, payload.errorParams);
  }
  return payload.error || t(locale, "errorUnknown");
}
