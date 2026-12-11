import en from './locales/en.json'
import es from './locales/es.json'

const flatten = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`]))

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

// Keys built dynamically (t(`status.${x}`), errors.*) are not seen by the regex; static t('...') calls only.
const used = new Set(
  Object.values(sources).flatMap((src) => [...src.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)].map((m) => m[1]!)),
)

describe.each([['en', en], ['es', es]] as const)('i18n keys in %s', (_, locale) => {
  const have = new Set(flatten(locale).map((k) => k.replace(/_(one|other)$/, '')))
  it('has every key used in src', () => {
    expect([...used].filter((k) => !have.has(k))).toEqual([])
  })
})

it('en and es define the same keys', () => {
  expect(flatten(es).sort()).toEqual(flatten(en).sort())
})
