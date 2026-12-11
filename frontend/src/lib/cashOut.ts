import { parseMoney } from './money'

export interface CashOutSummary {
  amounts: (number | null)[] // null = empty or unparseable input
  complete: boolean
  putIn: number
  leavingWith: number
  difference: number // leavingWith - putIn; negative = money missing
}

const cents = (n: number) => Math.round(n * 100)

// Sums in integer cents so 0.1 + 0.2 style float drift never shows up as a fake difference.
export function summarizeCashOuts(buyIns: number[], inputs: string[]): CashOutSummary {
  const amounts = inputs.map((s) => parseMoney(s))
  const putIn = buyIns.reduce((sum, n) => sum + cents(n), 0)
  const leavingWith = amounts.reduce<number>((sum, n) => sum + (n === null ? 0 : cents(n)), 0)
  return {
    amounts,
    complete: amounts.every((n) => n !== null),
    putIn: putIn / 100,
    leavingWith: leavingWith / 100,
    difference: (leavingWith - putIn) / 100,
  }
}

// Approximate: the backend decides the real split.
export const evenShare = (difference: number, players: number) =>
  players === 0 ? 0 : Math.round((Math.abs(difference) * 100) / players) / 100
