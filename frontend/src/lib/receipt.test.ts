import { player } from '../test/fixtures'
import { barcodeWidths, computeAwards, receiptCode, receiptFilename, receiptRows } from './receipt'

const rows = (...ps: Parameters<typeof player>[]) => receiptRows(ps.map((a) => player(...a)))

it('orders rows by net descending, keeping input order on ties', () => {
  const r = rows(['a', 'A', { net: -10 }], ['b', 'B', { net: 30 }], ['c', 'C', { net: 30 }], ['d', 'D', { net: null }])
  expect(r.map((x) => x.player.displayName)).toEqual(['B', 'C', 'D', 'A'])
  expect(r[3]!.entries).toBe(1)
})

it('awards MVP and cashier to unique leaders', () => {
  const a = computeAwards(rows(['a', 'Ana', { net: 300, refillCount: 0 }], ['b', 'Bo', { net: -300, refillCount: 2 }], ['c', 'Cy', { net: 0, refillCount: 1 }]))
  expect(a.mvp?.player.displayName).toBe('Ana')
  expect(a.cashier?.player.displayName).toBe('Bo')
  expect(a.cashier?.entries).toBe(3)
})

it('skips awards on ties, no winner or no rebuys', () => {
  expect(computeAwards(rows(['a', 'A', { net: 50, refillCount: 1 }], ['b', 'B', { net: 50, refillCount: 1 }]))).toEqual({ mvp: null, cashier: null })
  expect(computeAwards(rows(['a', 'A', { net: 0 }], ['b', 'B', { net: 0 }]))).toEqual({ mvp: null, cashier: null })
  expect(computeAwards([])).toEqual({ mvp: null, cashier: null })
})

it('barcode is deterministic per id and varies between ids', () => {
  const w = barcodeWidths('abc')
  expect(w).toEqual(barcodeWidths('abc'))
  expect(w).not.toEqual(barcodeWidths('abd'))
  expect(w.every((x) => x >= 1 && x <= 3)).toBe(true)
})

it('builds the filename and the caption code from the date', () => {
  const d = new Date(2026, 11, 5, 21, 30)
  expect(receiptFilename(d)).toBe('poker-night-2026-12-05.png')
  expect(receiptCode(d)).toBe('PKR-0512-2026-SUMMARY')
})
