import { formatMoney, parseMoney } from './money'

describe('formatMoney', () => {
  it('omits decimals for whole amounts and uses a $ for UYU', () => {
    expect(formatMoney(100, 'UYU', 'en')).toBe('$100')
    expect(formatMoney(100, 'UYU', 'es')).toMatch(/^\$\s?100$/)
  })
  it('shows two decimals otherwise', () => {
    expect(formatMoney(12.5, 'USD', 'en')).toBe('$12.50')
    expect(formatMoney(12.5, 'UYU', 'es')).toMatch(/12,50$/)
  })
})

describe('parseMoney', () => {
  it.each([
    ['$ 100', 100],
    ['100,50', 100.5],
    ['100.5', 100.5],
    ['1.000,50', 1000.5],
    ['1,000.50', 1000.5],
    [' 75 ', 75],
    ['1.500', 1500],
    ['1,500', 1500],
    ['12.345.678', 12345678],
  ])('parses %j', (input, expected) => expect(parseMoney(input)).toBe(expected))

  it.each(['', 'abc', '$', '.'])('returns null for %j', (input) => expect(parseMoney(input)).toBeNull())
})
