import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const keys = new Set(
  JSON.parse(await fs.readFile(path.join(root, 'src/i18n/keys.json'), 'utf8'))
)
const sources = await fs.readdir(path.join(root, 'src'), { recursive: true })
for (const name of sources) {
  if (!/\.(tsx?|astro)$/.test(name) || name.includes('__tests__')) continue
  const text = await fs.readFile(path.join(root, 'src', name), 'utf8')
  const source = ts.createSourceFile(
    name,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 't' &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      keys.add(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

const catalogs = {}
for (const [language, file] of Object.entries({
  en: 'en',
  zhCN: 'zh',
  zhTW: 'zh-TW',
  fr: 'fr',
  ja: 'ja',
  ru: 'ru',
  vi: 'vi',
})) {
  const source = JSON.parse(
    await fs.readFile(
      path.join(root, `../web/src/i18n/locales/${file}.json`),
      'utf8'
    )
  ).translation
  const translation = {}
  for (const key of [...keys].sort()) {
    if (!source[key]) throw new Error(`Missing ${language} translation: ${key}`)
    translation[key] = source[key]
  }
  catalogs[language] = { translation }
}

const output = path.join(root, 'src/i18n/catalogs.json')
const content = `${JSON.stringify(catalogs, null, 2)}\n`
if (process.argv.includes('--check')) {
  const current = await fs.readFile(output, 'utf8').catch(() => '')
  if (current !== content) {
    throw new Error(
      'Site translations are out of date. Run bun run i18n:sync in site/.'
    )
  }
} else {
  await fs.writeFile(output, content)
}
console.log(
  `Site translations: ${keys.size} keys, ${Object.keys(catalogs).length} languages`
)
