// DeepL keys are opaque tokens (Free keys commonly end with ":fx").
// Reject empty, whitespace-containing or implausibly short/long values before storing.
export function isValidDeeplKey(value: string): boolean {
  const key = value.trim();
  return key.length >= 16 && key.length <= 200 && /^[^\s]+$/.test(key);
}
