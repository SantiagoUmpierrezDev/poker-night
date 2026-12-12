export type Currency = 'UYU' | 'USD'

export function formatMoney(amount: number, currency: Currency, lang: string, fixed = false): string {
  return new Intl.NumberFormat(lang === 'es' ? 'es-UY' : 'en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: !fixed && Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

// The last "." or "," is the decimal separator; any earlier ones are thousands separators.
// Exception: one separator kind with only 3-digit groups ("1.500", "12,345,678") is thousands (es-UY style).
export function parseMoney(input: string): number | null {
  const s = input.replace(/[^\d.,]/g, '')
  if (/^[1-9]\d*(\.\d{3})+$|^[1-9]\d*(,\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''))
  const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','))
  const n = Number(i < 0 ? s : `${s.slice(0, i).replace(/[.,]/g, '')}.${s.slice(i + 1)}`)
  return s !== '' && Number.isFinite(n) ? n : null
}
