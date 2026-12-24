import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pickLang, format, SUPPORTED_LANGS, HTML_LANG } from "../app/i18n.js";

const dir = new URL("../app/i18n/", import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
const load = (lang) => JSON.parse(fs.readFileSync(new URL(`${lang}.json`, dir), "utf8"));
const en = load("en");
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const tagNames = (s) => new Set([...s.matchAll(/<\/?([a-zA-Z0-9]+)/g)].map((m) => m[1].toLowerCase()));
// Shipped on main before this test existed (2 lines vs English's 3); kept as is.
const LINE_COUNT_EXCEPTIONS = new Set(["zh.handsIllegal"]);
const SAFE_INLINE = ["b", "strong", "i", "em", "br", "code", "kbd"];
const VOID = new Set(["br", "img", "hr", "input", "wbr"]);
const balanced = (s) => {
  const open = {};
  for (const m of s.matchAll(/<(\/?)([a-zA-Z0-9]+)[^>]*?(\/?)>/g)) {
    const name = m[2].toLowerCase();
    if (VOID.has(name) || m[3]) continue;
    open[name] = (open[name] || 0) + (m[1] ? -1 : 1);
  }
  return Object.values(open).every((n) => n === 0);
};

for (const f of files) {
  const lang = f.replace(".json", "");
  test(`${lang}.json: same keys as en, nothing empty, placeholders and line breaks kept, HTML tags only from English (or safe inline) and closed`, () => {
    const tb = load(lang);
    assert.deepEqual(Object.keys(tb).sort(), Object.keys(en).sort());
    for (const [k, v] of Object.entries(tb)) {
      assert.equal(typeof v, "string", `${lang}.${k}`);
      assert.ok(v.trim().length > 0, `${lang}.${k} is empty`);
      assert.deepEqual(placeholders(v), placeholders(en[k]), `${lang}.${k} placeholders`);
      if (!LINE_COUNT_EXCEPTIONS.has(`${lang}.${k}`))
        assert.equal(v.split("\n").length, en[k].split("\n").length, `${lang}.${k} line count`);
      // Translations may use fewer tags than English, but only tag types English uses, and closed.
      const allowed = new Set([...tagNames(en[k]), ...SAFE_INLINE]);
      for (const n of tagNames(v)) assert.ok(allowed.has(n), `${lang}.${k}: <${n}> not in English`);
      assert.ok(balanced(v), `${lang}.${k}: unbalanced HTML tags`);
    }
  });
}

test("pickLang: saved choice, then browser languages, then English", () => {
  assert.equal(pickLang("ja", ["ko-KR"]), "ja");
  assert.equal(pickLang("xx", ["ko-KR", "en"]), "ko");
  assert.equal(pickLang(null, ["pt-BR"]), "en");
  assert.equal(pickLang(null, ["fr-CA", "en"]), "fr");
  assert.equal(pickLang(null, []), "en");
  assert.equal(pickLang(null, undefined), "en");
});

test("pickLang: Traditional Chinese tags pick zh-Hant, the rest of Chinese picks zh", () => {
  for (const t of ["zh-TW", "zh-HK", "zh-MO", "zh-Hant", "zh-Hant-TW", "zh-Hant-HK", "ZH-tw"])
    assert.equal(pickLang(null, [t]), "zh-Hant", t);
  for (const t of ["zh", "zh-CN", "zh-SG", "zh-Hans", "zh-Hans-CN", "zh-Hans-HK"])
    assert.equal(pickLang(null, [t]), "zh", t);
  assert.equal(pickLang("zh-Hant", ["zh-CN"]), "zh-Hant");
  assert.equal(pickLang("zh", ["zh-TW"]), "zh");
  assert.equal(pickLang(null, ["pt-BR", "zh-TW", "en"]), "zh-Hant");
});

test("format replaces every {name}, leaves unknown ones", () => {
  assert.equal(format("a {x} b {x} {y}", { x: 1 }), "a 1 b 1 {y}");
  assert.equal(format("plain"), "plain");
});

test("every supported language has an <html lang> value", () => {
  for (const l of SUPPORTED_LANGS) assert.ok(HTML_LANG[l], l);
});
