import { evenShare, summarizeCashOuts } from './cashOut'

describe('summarizeCashOuts', () => {
  it('matches when totals are equal', () => {
    const s = summarizeCashOuts([100, 100], ['150', '50'])
    expect(s).toMatchObject({ putIn: 200, leavingWith: 200, difference: 0, complete: true })
  })

  it('reports missing money as negative and extra as positive', () => {
    expect(summarizeCashOuts([100, 100], ['150', '40']).difference).toBe(-10)
    expect(summarizeCashOuts([100, 100], ['150', '60']).difference).toBe(10)
  })

  it('does not drift on cents', () => {
    expect(summarizeCashOuts([0.3], ['0.1']).difference).toBe(-0.2)
    expect(summarizeCashOuts([0.3], ['0,10']).difference).toBe(-0.2)
    expect(summarizeCashOuts([0.1, 0.2], ['0.2', '0.1']).difference).toBe(0)
  })

  it('flags incomplete or invalid input', () => {
    const s = summarizeCashOuts([100, 100], ['100', ''])
    expect(s.complete).toBe(false)
    expect(s.amounts).toEqual([100, null])
    expect(summarizeCashOuts([100], ['abc']).complete).toBe(false)
    expect(summarizeCashOuts([100], ['0']).complete).toBe(true)
  })
})

it('evenShare rounds to cents', () => {
  expect(evenShare(-10, 3)).toBe(3.33)
  expect(evenShare(5, 2)).toBe(2.5)
  expect(evenShare(5, 0)).toBe(0)
})
