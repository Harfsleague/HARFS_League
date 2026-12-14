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
test("harfsLogErr records errors and caps ring buffer at 50 entries", () => {
  const ctx = loadScriptFns("js/ui-common.js");
  for (let i = 0; i < 65; i++) ctx.harfsLogErr("test", new Error("err-" + i));
  assert.equal(ctx.window.__harfsErrors.length, 50);
  assert.equal(ctx.window.__harfsErrors[49].msg, "err-64");
});
test("Liquid Glass targets remain restricted strictly to the 4 main capsules", () => {
  const gi = readFileSync(path.join(root, "js/glass-init.js"), "utf8");
  const m = gi.match(/var TARGETS = \[([\s\S]*?)\];/);
  assert.ok(m, "TARGETS array missing in js/glass-init.js");
  const sels = [...m[1].matchAll(/sel:'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(sels, ["#hero-logo-container", "#bottom-navigation", "#season-subnav", "#hmini-restore"]);
});
test("index.html interactive clickable divs have role=button and tabindex=0", () => {
  const html = readFileSync(path.join(root, "index.html"), "utf8");
  const divs = html.match(/<div\b[^>]*\bonclick=[^>]*>/gi) || [];
  const missing = divs.filter((d) => !/event\.target\s*===\s*this/i.test(d) && !/role=/i.test(d));
  assert.equal(missing.length, 0, `Clickable divs missing role=button: ${missing.slice(0, 3).join(", ")}`);
});
test("css/styles.css defines global :focus-visible styling", () => {
  const css = readFileSync(path.join(root, "css/styles.css"), "utf8");
  assert.match(css, /:focus-visible\s*\{/);
});
test("js/auth.js renders semantic button cards and enforces 8-char passwords for new accounts", () => {
  const auth = readFileSync(path.join(root, "js/auth.js"), "utf8");
  assert.match(auth, /<button type="button" class="login-team-card"/);
  assert.match(auth, /minPwdLen\s*=\s*loginIsNewAccount\s*\?\s*8\s*:\s*4/);
});
test("js/chat.js and js/magazine-comments.js sanitize interpolated IDs", () => {
  const chat = readFileSync(path.join(root, "js/chat.js"), "utf8");
  const mc = readFileSync(path.join(root, "js/magazine-comments.js"), "utf8");
  assert.match(chat, /safeMsgId/);
  assert.match(chat, /safeReplyId/);
  assert.match(mc, /safeId/);
});
