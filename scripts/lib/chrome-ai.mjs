export async function requireChromeAi(cdp, contextId) {
  const result = await cdp.send("Runtime.evaluate", {
    contextId,
    returnByValue: true,
    expression: 'typeof Translator === "undefined" || typeof LanguageDetector === "undefined" ? "missing" : "present"',
  });
  if (result.result.value !== "present") {
    throw new Error(
      "Environment: Chrome AI APIs (Translator/LanguageDetector) are not exposed in this browser. Use Chrome 138+ for the mocked browser regressions; Brave and older Chrome are not sufficient.",
    );
  }
}
