import { afterEach, expect, test } from 'bun:test'

import { JSDOM } from '../../../../web/node_modules/jsdom/lib/api.js'
import { getInitialLang } from '../i18n'

let dom
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')

afterEach(() => {
  dom?.window.close()
  if (originalWindow) {
    Object.defineProperty(globalThis, 'window', originalWindow)
  } else delete globalThis.window
})

function browser(language = 'en-US') {
  dom = new JSDOM('', { url: 'https://aixrelay.com/model-pricing' })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: dom.window,
  })
  Object.defineProperty(dom.window.navigator, 'languages', {
    value: [language],
  })
  Object.defineProperty(dom.window.navigator, 'language', { value: language })
  return dom.window
}

test('all seven New API language preferences take priority over the old site setting', () => {
  const win = browser()
  win.localStorage.setItem('site-lang', 'en')
  for (const language of ['zhCN', 'zhTW', 'en', 'fr', 'ja', 'ru', 'vi']) {
    win.localStorage.setItem('i18nextLng', language)
    expect(getInitialLang()).toBe(language)
  }
})

test('browser language tags and old bilingual preferences resolve to supported languages', () => {
  for (const [browserLanguage, expected] of [
    ['zh-CN', 'zhCN'],
    ['zh-TW', 'zhTW'],
    ['zh-Hant-HK', 'zhTW'],
    ['fr-FR', 'fr'],
    ['ja-JP', 'ja'],
    ['ru-RU', 'ru'],
    ['vi-VN', 'vi'],
    ['invalid', 'en'],
  ]) {
    browser(browserLanguage)
    expect(getInitialLang()).toBe(expected)
    dom.window.close()
  }
  const win = browser('en-US')
  win.localStorage.setItem('site-lang', 'zh')
  expect(getInitialLang()).toBe('zhCN')
})

test('blocked browser storage still allows browser-language detection', () => {
  const win = browser('ja-JP')
  Object.defineProperty(win, 'localStorage', {
    get() {
      throw new Error('Storage disabled')
    },
  })
  expect(getInitialLang()).toBe('ja')
})
