import type { SessionPlayer } from '../api/types'

export interface ReceiptRow { player: SessionPlayer; net: number; entries: number }
export interface Awards { mvp: ReceiptRow | null; cashier: ReceiptRow | null }

const entriesOf = (p: SessionPlayer) => 1 + p.refillCount

// Net descending; ties keep the original order (Array.sort is stable).
export function receiptRows(players: SessionPlayer[]): ReceiptRow[] {
  return players
    .map((player) => ({ player, net: player.net ?? 0, entries: entriesOf(player) }))
    .sort((a, b) => b.net - a.net)
}

const uniqueMax = (rows: ReceiptRow[], by: (r: ReceiptRow) => number): ReceiptRow | null => {
  const max = Math.max(...rows.map(by))
  const top = rows.filter((r) => by(r) === max)
  return top.length === 1 ? top[0]! : null
}

// An award goes to a single player: ties and "nothing to reward" (no winner, nobody rebought) yield null.
export function computeAwards(rows: ReceiptRow[]): Awards {
  if (rows.length === 0) return { mvp: null, cashier: null }
  const mvp = uniqueMax(rows, (r) => r.net)
  const cashier = uniqueMax(rows, (r) => r.entries)
  return {
    mvp: mvp && mvp.net > 0 ? mvp : null,
    cashier: cashier && cashier.entries > 1 ? cashier : null,
  }
}

// Alternating bar/space widths (1..3 units), always the same for a given id.
export function barcodeWidths(id: string, count = 47): number[] {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  let s = h >>> 0
  return Array.from({ length: count }, () => {
    s = (s + 0x6d2b79f5) >>> 0 // mulberry32
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return 1 + (((t ^ (t >>> 14)) >>> 0) % 3)
  })
}

const pad = (n: number) => String(n).padStart(2, '0')

export function receiptFilename(date: Date): string {
  return `poker-night-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.png`
}

export const receiptCode = (date: Date) => `PKR-${pad(date.getDate())}${pad(date.getMonth() + 1)}-${date.getFullYear()}-SUMMARY`
