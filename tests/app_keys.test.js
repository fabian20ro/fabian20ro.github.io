'use strict';

const app = require('../app.js');
const assert = require('node:assert');
const { test } = require('node:test');
const { getDefaultLang, setLang, translations, t } = app;

test('translation key contract', (t) => {
  console.log('Running translation key contract tests...');
  const languages = Object.keys(app.translations);
  const baseLang = 'en';
  const baseTranslations = app.translations[baseLang];
  const baseKeys = Object.keys(baseTranslations);

  languages.forEach((lang) => {
    if (lang === baseLang) return;
    const trans = app.translations[lang];
    baseKeys.forEach((key) => {
      const val = trans[key];
      assert.ok(
        key in trans,
        `Missing translation key: "${key}" in language: ${lang}`
      );
      assert.ok(
        typeof val === 'string' && val.trim().length > 0,
        `Invalid translation for key: "${key}" in language: ${lang}`
      );
    });
  });
});

test('THANK_YOU_LANGUAGES integrity', () => {
  console.log('Running THANK_YOU_LANGUAGES integrity tests...');
  app.THANK_YOU_LANGUAGES.forEach((langData, index) => {
    assert.ok(langData.name, `Index ${index}: Missing name object`);
    assert.ok(typeof langData.name === 'object', `Index ${index}: name must be an object`);
    assert.ok(langData.name.en, `Index ${index}: Missing 'en' key in lang.name`);
    assert.ok(langData.name.ro, `Index ${index}: Missing 'ro' key in lang.name`);
    assert.ok(langData.flag, `Index ${index}: Missing flag`);
    assert.ok(langData.thankYou, `Index ${index}: Missing thankYou string`);
    assert.ok(langData.thankYouPhonetic, `Index ${index}: Missing thankYouPhonetic string`);
    assert.ok(langData.welcome, `Index ${index}: Missing welcome string`);
    assert.ok(langData.welcomePhonetic, `Index ${index}: Missing welcomePhonetic string`);
  });
});

test('project sections integrity', () => {
  console.log('Checking project sections...');
  const languages = Object.keys(app.translations);
  Object.entries(app.projectSections).forEach(([sectionName, sectionItems]) => {
    assert.ok(Array.isArray(sectionItems), `Section ${sectionName} should be an array`);
    sectionItems.forEach((item, index) => {
      ['titleKey', 'descKey', 'linkKey'].forEach(key => {
        if (item[key]) {
          languages.forEach((lang) => {
            const trans = app.translations[lang];
            assert.ok(
              item[key] in trans,
              `Missing translation key: "${item[key]}" for section ${sectionName} index ${index} in language: ${lang}`
            );
          });
        }
      });
    });
  });
});

test('t() edge cases', () => {
  setLang('en');
  assert.strictEqual(t('nonexistent'), 'nonexistent');
  assert.strictEqual(t('title'), "Fabian's Projects");

  setLang('ro');
  assert.strictEqual(t('title'), 'Proiectele lui Fabian');
  assert.strictEqual(t('app_status'), 'Statusul aplicației');

  setLang('fr');
  assert.strictEqual(t('title'), 'Les projets de Fabian');
});

test('t() explicit language parameter', () => {
  console.log('Running t() explicit language parameter tests...');
  setLang('en');
  assert.strictEqual(t('title', 'fr'), 'Les projets de Fabian');
  assert.strictEqual(t('title', 'RO-RO'), 'Proiectele lui Fabian');
  assert.strictEqual(t('title'), "Fabian's Projects");
  assert.strictEqual(t('nonexistent', 'fr'), 'nonexistent');
});

test('normalizeLang resolution', () => {
  console.log('Running normalizeLang resolution tests...');
  assert.strictEqual(app.normalizeLang('ro-RO'), 'ro');
  assert.strictEqual(app.normalizeLang('fr_FR'), 'fr');
  assert.strictEqual(app.normalizeLang('  DE  '), 'de');
  assert.strictEqual(app.normalizeLang('jp'), 'en');
  assert.strictEqual(app.normalizeLang(123), 'en');
  // Region subtags are joined by hyphen or underscore only (app.js documents
  // 'ro-RO' / 'ro_RO' as the prefix forms): a dot-joined tag is malformed and
  // must fall through to 'en', never prefix-match the supported base it starts
  // with. A separator-less startsWith(s) regression would pass every earlier
  // case yet turn 'de.at' into 'de'.
  assert.strictEqual(app.normalizeLang('de.at'), 'en');
});

test('getToggleTargetLang language toggle contract', () => {
  console.log('Running getToggleTargetLang contract tests...');
  const languages = Object.keys(app.translations);
  languages.forEach((lang) => {
    const expected = lang === 'en' ? 'ro' : 'en';
    assert.strictEqual(
      app.getToggleTargetLang(lang),
      expected,
      `getToggleTargetLang("${lang}") should resolve to "${expected}"`
    );
  });
  assert.strictEqual(app.getToggleTargetLang('EN-GB'), 'ro');
  assert.strictEqual(app.getToggleTargetLang('FR_FR'), 'en');
  assert.strictEqual(app.getToggleTargetLang(123), 'ro');
});

test('t() EN fallback targets the en dictionary, not the active language', () => {
  console.log('Running t() EN fallback specificity tests...');
  setLang('ro');
  const saved = translations.pt['title'];
  delete translations.pt['title'];
  const result = t('title', 'pt');
  translations.pt['title'] = saved;
  assert.strictEqual(
    result,
    "Fabian's Projects",
    'key missing from $lang must fall back to the en dictionary, not the active ro language'
  );

  const savedRo = translations.ro['app_status'];
  delete translations.ro['app_status'];
  try {
    assert.strictEqual(
      t('app_status'),
      'App status',
      'key missing from the active language must fall back to the en dictionary'
    );
  } finally {
    translations.ro['app_status'] = savedRo;
  }
});

test('t() treats an empty-string translation value as missing', () => {
  console.log('Running t() empty-string value fallback tests...');
  // The key exists in the language dictionary but its value is falsy:
  // t() must fall back to the en dictionary instead of leaking "".
  const saved = translations.pt['title'];
  translations.pt['title'] = '';
  try {
    assert.strictEqual(
      t('title', 'pt'),
      "Fabian's Projects",
      'empty-string value in a supported language must fall back to en, not return ""'
    );
  } finally {
    translations.pt['title'] = saved;
  }
});

test('t() blank-only $lang is truthy and resolves to the en dictionary, unlike a falsy empty string', () => {
  console.log('Running t() blank-vs-empty $lang divergence tests...');
  // The guard `($lang && normalizeLang($lang)) || currentLang` treats the two
  // blank inputs differently:
  //   ''    is falsy   -> short-circuits to the ACTIVE currentLang
  //   '   ' is truthy  -> reaches normalizeLang, which trims to '' and
  //                       defaults to 'en' -> the English dictionary
  // That divergence is only observable with a non-default active language.
  setLang('fr');
  assert.strictEqual(
    t('title', '   '),
    "Fabian's Projects",
    "whitespace-only $lang is truthy, normalizes to 'en', and must NOT leak the active fr language"
  );
  assert.strictEqual(
    t('title', ''),
    'Les projets de Fabian',
    "empty-string $lang is falsy and must resolve the active fr language, not a hardcoded 'en'"
  );
  setLang('en');
});

test('t() returns the key itself when both the target and en dictionaries hold falsy values', () => {
  console.log('Running t() double-falsy fallback tests...');
  const savedPt = translations.pt['title'];
  const savedEn = translations.en['title'];
  translations.pt['title'] = '';
  translations.en['title'] = '';
  try {
    assert.strictEqual(
      t('title', 'pt'),
      'title',
      'falsy values in both pt and en must fall through to the key itself, not return an empty string'
    );
  } finally {
    translations.pt['title'] = savedPt;
    translations.en['title'] = savedEn;
  }
});

test('the "lang" storage key only honors explicit en/ro toggle choices', () => {
  // The toggle can only produce en or ro, but setLang persists whatever it
  // resolves, so a first visit on a French browser stores "fr". On reload that
  // inferred choice must not win: getDefaultLang re-derives from the browser.
  // languageContract.test.js pins the stored "ro"/"en"/null/"de-DE" values,
  // but none pins the supported base code that production itself stores.
  const saved = { lang: 'fr' };
  const originalStorage = globalThis.localStorage;
  const originalNavigator = globalThis.navigator;
  const hadStorage = 'localStorage' in globalThis;
  const hadNavigator = 'navigator' in globalThis;
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: (key) => (key in saved ? saved[key] : null) },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { language: 'de-DE', languages: ['de-DE', 'de', 'en'] },
      configurable: true,
      writable: true,
    });
    assert.strictEqual(
      getDefaultLang(),
      'de',
      "stored 'fr' (supported but not a toggle target) must defer to the browser language"
    );
  } finally {
    if (hadStorage) {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalStorage,
        configurable: true,
        writable: true,
      });
    } else {
      delete globalThis.localStorage;
    }
    if (hadNavigator) {
      Object.defineProperty(globalThis, 'navigator', {
        value: originalNavigator,
        configurable: true,
        writable: true,
      });
    } else {
      delete globalThis.navigator;
    }
  }
});

test('Home keydown honors prefers-reduced-motion', () => {
  console.log('Running Home keydown reduced-motion tests...');
  const appPath = require.resolve('../app.js');
  const savedGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: globalThis.localStorage,
    setInterval: globalThis.setInterval,
    IntersectionObserver: globalThis.IntersectionObserver,
  };
  const had = {
    window: 'window' in globalThis,
    document: 'document' in globalThis,
    navigator: 'navigator' in globalThis,
    localStorage: 'localStorage' in globalThis,
    setInterval: 'setInterval' in globalThis,
    IntersectionObserver: 'IntersectionObserver' in globalThis,
  };

  const keydownHandlers = [];
  const scrollToCalls = [];
  let reducedMotion = false;
  const observerStub = function () {
    this.observe = () => {};
    this.disconnect = () => {};
  };

  const windowStub = {
    addEventListener: (type, fn) => {
      if (type === 'keydown') keydownHandlers.push(fn);
    },
    matchMedia: (query) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
    }),
    scrollTo: (opts) => { scrollToCalls.push(opts); },
    setInterval: () => 1,
    IntersectionObserver: observerStub,
  };
  const documentStub = {
    getElementById: () => null,
    querySelector: (sel) => (sel === '.activity-section' ? {} : null),
    querySelectorAll: () => [],
    addEventListener: () => {},
    visibilityState: 'visible',
    documentElement: { setAttribute: () => {}, getAttribute: () => null, lang: '' },
    title: '',
  };
  const storageStub = { getItem: () => null, setItem: () => {} };
  const navigatorStub = { language: 'en-US', languages: ['en-US'] };

  const freshRequire = () => {
    delete require.cache[appPath];
    return require(appPath);
  };

  try {
    Object.defineProperty(globalThis, 'window', { value: windowStub, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: documentStub, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: navigatorStub, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: storageStub, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'setInterval', { value: () => 1, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'IntersectionObserver', { value: observerStub, configurable: true, writable: true });

    // Default preference: animated smooth scroll.
    reducedMotion = false;
    freshRequire();
    assert.strictEqual(keydownHandlers.length, 1, 'init() should register one Home keydown listener');
    keydownHandlers[0]({ key: 'Home' });
    assert.deepStrictEqual(scrollToCalls, [{ top: 0, behavior: 'smooth' }]);

    // Reduced-motion preference: instant scroll instead.
    keydownHandlers.length = 0;
    scrollToCalls.length = 0;
    reducedMotion = true;
    freshRequire();
    assert.strictEqual(keydownHandlers.length, 1, 'init() should register one Home keydown listener');
    keydownHandlers[0]({ key: 'Home' });
    assert.deepStrictEqual(scrollToCalls, [{ top: 0, behavior: 'auto' }]);
  } finally {
    for (const key of Object.keys(had)) {
      if (had[key]) {
        Object.defineProperty(globalThis, key, { value: savedGlobals[key], configurable: true, writable: true });
      } else {
        delete globalThis[key];
      }
    }
    delete require.cache[appPath];
  }
});
