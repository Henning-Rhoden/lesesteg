import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

async function loadModule(entry) {
  const source = (await build({ entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node" }))
    .outputFiles[0].text;
  const mod = { exports: {} };
  Function("module", "exports", source)(mod, mod.exports);
  return mod.exports;
}

const { cleanForAnalysis, estimatedLanguage } = await loadModule("extension/src/content/detection.ts");

test("cleanForAnalysis removes links, mentions, hashtags and emoji", () => {
  assert.equal(cleanForAnalysis("Hello https://example.com @user #tag 😀 world"), "Hello world");
});

test("heuristic recognises common non-Latin writing systems", () => {
  const cases = [
    ["Αυτό είναι ένα αρκετά μεγάλο δείγμα ελληνικού κειμένου για δοκιμή.", "el"],
    ["이것은 언어 감지를 확인하기 위한 충분히 긴 한국어 문장입니다.", "ko"],
    ["هذه فقرة عربية طويلة بما فيه الكفاية لاختبار اكتشاف اللغة.", "ar"],
    ["זוהי דוגמה ארוכה מספיק בעברית כדי לבדוק זיהוי שפה.", "he"],
    ["यह भाषा पहचान की जाँच के लिए एक पर्याप्त लंबा हिंदी वाक्य है।", "hi"],
    ["นี่คือข้อความภาษาไทยที่ยาวพอสำหรับการทดสอบการตรวจจับภาษา", "th"],
    ["这是一个足够长的中文示例文本，用来检查语言识别是否正常工作。", "zh"],
    ["これは日本語のテキストです。ひらがなとカタカナが含まれています。", "ja"],
  ];
  for (const [text, expected] of cases) {
    const result = estimatedLanguage(text);
    assert.equal(result?.language, expected, `${expected}: ${JSON.stringify(result)}`);
    assert.equal(result?.method, "heuristic");
  }
});

test("heuristic still detects Latin languages and rejects short text", () => {
  const english = estimatedLanguage(
    "This is a sufficiently long sample text that has the words and with that from the list.",
  );
  assert.equal(english?.language, "en");
  assert.equal(estimatedLanguage("Hello world"), null);
  assert.equal(estimatedLanguage("12345 67890 !!!"), null);
});
