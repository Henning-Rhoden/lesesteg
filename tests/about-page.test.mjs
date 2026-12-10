import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

const html = await readFile("public/about.html", "utf8");
const script = await readFile("public/about.js", "utf8");

function setup({ denyStorage = false } = {}) {
  const dom = new JSDOM(html, { url: "https://example.com/about.html", runScripts: "outside-only" });
  if (denyStorage) {
    Object.defineProperty(dom.window, "localStorage", {
      get() {
        throw new dom.window.DOMException("denied", "SecurityError");
      },
    });
  }
  dom.window.eval(script);
  return dom;
}

function choose(dom, value) {
  const select = dom.window.document.querySelector("#language-select");
  select.value = value;
  select.dispatchEvent(new dom.window.Event("change"));
}

test("about page translates every marked element in both languages", () => {
  const dom = setup();
  const document = dom.window.document;
  for (const value of ["en", "de"]) {
    choose(dom, value);
    assert.equal(document.documentElement.lang, value);
    for (const element of document.querySelectorAll("[data-i18n]")) {
      assert.ok(element.textContent.trim(), `${value}: empty ${element.dataset.i18n}`);
      assert.notEqual(element.textContent, element.dataset.i18n, `${value}: missing ${element.dataset.i18n}`);
    }
  }
  choose(dom, "de");
  assert.equal(document.querySelector(".eyebrow").textContent, "ÜBER LINGOLENS");
  dom.window.close();
});

test("about page language choice works when localStorage is unavailable", () => {
  const dom = setup({ denyStorage: true });
  choose(dom, "de");
  assert.equal(dom.window.document.documentElement.lang, "de");
  assert.equal(dom.window.document.querySelector("#language-select").value, "de");
  dom.window.close();
});
