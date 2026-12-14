// Zero-dependency automated unit tests for HARFS League (Node 20+ built-in node:test).
// Run locally or in CI: node --test scripts/run-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
function loadScriptFns(relPath, extraGlobals = {}) {
  const code = readFileSync(path.join(root, relPath), "utf8");
  const ctx = vm.createContext({
    console,
    window: {},
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: {},
    ...extraGlobals,
  });
  vm.runInContext(code, ctx, { filename: relPath });
  return ctx;
}
test("escapeHtml escapes HTML tags and attribute quotes", () => {
  const ctx = loadScriptFns("js/ui-common.js");
  assert.equal(ctx.escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(ctx.escapeHtml("a'b\"c&d"), "a&#39;b&quot;c&amp;d");
  assert.equal(ctx.escapeHtml(null), "");
});
test("toEnglishDigits converts Persian digits accurately", () => {
  const ctx = loadScriptFns("js/config.js");
  assert.equal(ctx.toEnglishDigits("فصل ۱۴۰۵ — امتیاز ۲۳"), "فصل 1405 — امتیاز 23");
  assert.equal(ctx.toEnglishDigits(""), "");
});
test("AI chat renderer neutralizes XSS payloads and preserves markdown", () => {
  const uiCtx = loadScriptFns("js/ui-common.js");
  const aiCtx = loadScriptFns("js/ai-chat.js", {
    escapeHtml: uiCtx.escapeHtml,
    wrapBidiIsolates: (s) => s,
    pullRevealMake: () => ({}),
  });
  const out = aiCtx.renderAiMessageBody('**Real Madrid** <img src=x onerror="alert(1)">');
  assert.ok(out.includes("<b>Real Madrid</b>"));
  assert.ok(!out.includes("<img"));
  assert.ok(out.includes("&lt;img"));
});
test("index.html enforces CSP and defers non-critical CSS", () => {
  const html = readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /http-equiv="Content-Security-Policy"/i);
  for (const css of ["css/fonts-inline.css", "css/chat.css", "css/flow.css", "css/mba.css", "css/lite-vendor.css"]) {
    assert.match(html, new RegExp(`href="${css.replace(".", "\\.")}"[^>]*media="print"`));
  }
});
test("css/effects.css stays free of inline Base64 @font-face blobs", () => {
  const eff = readFileSync(path.join(root, "css/effects.css"), "utf8");
  assert.ok(!eff.includes("data:font/woff2;base64,"), "Found inline Base64 font in css/effects.css");
});
test("fonts/manifest.json and data/snapshot.json are valid structured JSON", () => {
  const fonts = JSON.parse(readFileSync(path.join(root, "fonts/manifest.json"), "utf8"));
  assert.ok(Array.isArray(fonts) && fonts.length > 0);
  for (const item of fonts) {
    assert.ok(typeof item.id === "string" && typeof item.file === "string");
  }
  const snap = JSON.parse(readFileSync(path.join(root, "data/snapshot.json"), "utf8"));
  assert.ok(snap && typeof snap === "object");
});
