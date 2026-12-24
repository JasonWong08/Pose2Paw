/**
 * UI strings: one JSON file per language in ./i18n/. English is the fallback for any missing key.
 * Only English and the chosen language are fetched; each file is fetched once.
 */
export const SUPPORTED_LANGS = ["en", "zh", "zh-Hant", "fr", "es", "ja", "ko"];
export const HTML_LANG = { en: "en", zh: "zh-CN", "zh-Hant": "zh-Hant", fr: "fr", es: "es", ja: "ja", ko: "ko" };

/** Chinese tags that mean Traditional script: zh-Hant(-*), or a Taiwan / Hong Kong / Macau region without zh-Hans. */
function isTraditionalChinese(parts) {
  if (parts.includes("hant")) return true;
  if (parts.includes("hans")) return false;
  return parts.some((p) => p === "tw" || p === "hk" || p === "mo");
}

/** Saved choice if supported, else the first supported browser language (by its primary subtag; Chinese split by script), else English. */
export function pickLang(saved, navigatorLangs) {
  if (SUPPORTED_LANGS.includes(saved)) return saved;
  for (const tag of navigatorLangs || []) {
    const parts = String(tag).toLowerCase().split("-");
    const primary = parts[0];
    if (primary === "zh") return isTraditionalChinese(parts.slice(1)) ? "zh-Hant" : "zh";
    if (SUPPORTED_LANGS.includes(primary)) return primary;
  }
  return "en";
}

/** Replace every {name} with vars[name]; unknown names stay as they are. */
export function format(s, vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

const tables = new Map();
const pending = new Map();

/** Fetch ./i18n/<lang>.json once; resolves to the table. */
export function loadLang(lang) {
  if (tables.has(lang)) return Promise.resolve(tables.get(lang));
  if (!pending.has(lang)) {
    const url = new URL(`./i18n/${lang}.json`, import.meta.url);
    pending.set(
      lang,
      // no-cache: revalidate, so an updated translation shows without a hard reload.
      fetch(url, { cache: "no-cache" })
        .then((r) => {
          if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
          return r.json();
        })
        .then((tb) => {
          tables.set(lang, tb);
          return tb;
        })
        .finally(() => pending.delete(lang))
    );
  }
  return pending.get(lang);
}

/** The loaded table for lang, or undefined if it isn't loaded. */
export function langTable(lang) {
  return tables.get(lang);
}
