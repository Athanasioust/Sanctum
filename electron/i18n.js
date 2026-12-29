// The shell's own texts (menu, splash, dialogs), from the same dictionaries as
// the app. The language is the `sanctum_locale` cookie Settings writes.

const fs = require("node:fs");
const path = require("node:path");

const COOKIE = "sanctum_locale";
const DICTIONARIES = path.join(__dirname, "..", "src", "lib", "i18n", "dictionaries");

function read(locale) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DICTIONARIES, `${locale}.json`), "utf8"));
  } catch {
    return null;
  }
}

const english = read("en") ?? {};
let current = "en";
let dictionary = english;

function setLanguage(locale) {
  const next = /^[a-z]{2}$/.test(locale ?? "") ? read(locale) : null;
  current = next ? locale : "en";
  dictionary = next ?? english;
}

function t(key, params = {}) {
  const text = dictionary[key] ?? english[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (whole, name) => params[name] ?? whole);
}
t.locale = () => current;

async function loadLanguage(session) {
  try {
    const cookies = await session.cookies.get({ name: COOKIE });
    // Older versions may have left one per host name; the newest choice wins.
    cookies.sort((a, b) => (b.expirationDate ?? 0) - (a.expirationDate ?? 0));
    setLanguage(cookies[0]?.value);
  } catch {
    setLanguage("en");
  }
}

function onLanguageChange(session, listener) {
  session.cookies.on("changed", (_event, cookie, _cause, removed) => {
    if (removed || cookie.name !== COOKIE || cookie.value === current) return;
    setLanguage(cookie.value);
    listener();
  });
}

module.exports = { t, loadLanguage, onLanguageChange };
