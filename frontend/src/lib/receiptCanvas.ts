import type { TFunction } from 'i18next'
import qrcode from 'qrcode-generator'
import type { SessionResponse } from '../api/types'
import { formatMoney } from './money'
import { barcodeWidths, computeAwards, receiptCode, receiptRows } from './receipt'

const W = 540, SCALE = 2 // 1080px PNG
const M = 24 // dark margin around the paper
const L = M + 24, R = W - M - 24 // text column
const INK = '#141414', GREY = '#77756e', LOSS = '#B81D32', WIN = '#1E7A4C'
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace'
const DISPLAY = '"Big Shoulders Display", Impact, sans-serif'
const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700&display=swap'

// Same markup as components/Logo.tsx (fixed colours).
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 56 56"><circle cx="28" cy="28" r="28" fill="#D7263D"/><circle cx="28" cy="28" r="26" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="9 18.2"/><circle cx="28" cy="28" r="16" fill="none" stroke="#fff" stroke-width="1.5"/><path fill="#fff" d="M28 17c0 0-9 7.5-9 12a4.5 4.5 0 0 0 7.6 3.2L25.5 38h5l-1.1-5.8A4.5 4.5 0 0 0 37 29c0-4.5-9-12-9-12z"/></svg>`

async function loadFonts() {
  if (!document.querySelector('link[data-receipt-fonts]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS_CSS })
    link.dataset.receiptFonts = ''
    document.head.append(link)
    await new Promise((ok) => { link.onload = link.onerror = ok; setTimeout(ok, 4000) })
  }
  // Offline or blocked: fall through to the fallback faces instead of failing the receipt.
  await Promise.race([
    Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 14px "IBM Plex Mono"`, 'ÁÉÍÓÚÑ0123456789'))
      .concat(document.fonts.load('800 40px "Big Shoulders Display"', 'POKER NIGHT'))),
    new Promise((ok) => setTimeout(ok, 4000)),
  ]).catch(() => undefined)
}

async function logoImage() {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`
  await img.decode()
  return img
}

function qrModules(text: string) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return { n, dark: (r: number, c: number) => qr.isDark(r, c) }
}

interface Ctx { s: SessionResponse; t: TFunction; lang: string; origin: string; logo: HTMLImageElement; now: Date }

// Lays the receipt out top to bottom and returns the paper's bottom edge; run once on a scratch canvas to measure.
function draw(c: CanvasRenderingContext2D, { s, t, lang, origin, logo, now }: Ctx, height: number): number {
  const loc = lang === 'es' ? 'es-UY' : 'en-US'
  const up = (x: string) => x.toLocaleUpperCase(loc)
  const money = (n: number) => formatMoney(n, s.currency, lang, true)
  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n))
  const sym = new Intl.NumberFormat(loc, { style: 'currency', currency: s.currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')!.value
  const when = new Date(s.settledAt ?? now)
  const date = new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(when)
  const time = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false }).format(when)

  const font = (px: number, bold = false) => { c.font = `${bold ? 700 : 400} ${px}px ${MONO}` }
  const fit = (str: string, max: number) => {
    let out = str
    while (out.length > 1 && c.measureText(out).width > max) out = out.slice(0, -1)
    return out === str ? str : `${out.trimEnd()}…`
  }
  const text = (str: string, x: number, y: number, align: CanvasTextAlign = 'left', color = INK) => {
    c.textAlign = align
    c.fillStyle = color
    c.fillText(str, x, y)
  }

  // Paper: torn zig-zag top and bottom edges over the dark margin.
  c.fillStyle = '#1b1b1f'
  c.fillRect(0, 0, W, height)
  const paperTop = M, paperBottom = height - M, tooth = 8
  c.save()
  c.shadowColor = 'rgba(0,0,0,.5)'
  c.shadowBlur = 18
  c.fillStyle = '#F7F6F2'
  c.beginPath()
  c.moveTo(M, paperTop)
  for (let x = M, up2 = true; x < W - M; x += tooth, up2 = !up2) c.lineTo(Math.min(x + tooth / 2, W - M), paperTop + (up2 ? 7 : 0))
  c.lineTo(W - M, paperBottom)
  for (let x = W - M, up2 = true; x > M; x -= tooth, up2 = !up2) c.lineTo(Math.max(x - tooth / 2, M), paperBottom - (up2 ? 7 : 0))
  c.closePath()
  c.fill()
  c.restore()

  let y = paperTop + 28
  const rule = () => {
    c.save()
    c.strokeStyle = INK
    c.lineWidth = 1.2
    c.setLineDash([5, 4])
    c.beginPath()
    c.moveTo(L, y)
    c.lineTo(R, y)
    c.stroke()
    c.restore()
    y += 22
  }
  const line = (str: string, bold = false, px = 13, color = INK) => { font(px, bold); text(up(str), L, y, 'left', color); y += px + 8 }
  const center = (str: string, bold = false, px = 13, color = INK) => { font(px, bold); text(up(str), W / 2, y, 'center', color); y += px + 8 }
  // "left ........ right" with dot leaders.
  const leader = (left: string, right: string, bold = false, color = INK) => {
    font(13, bold)
    const rw = c.measureText(right).width
    const l = fit(up(left), R - L - rw - 30)
    const dots = Math.max(2, Math.floor((R - L - rw - c.measureText(`${l}  `).width) / c.measureText('.').width))
    text(`${l} ${'.'.repeat(dots)}`, L, y)
    text(right, R, y, 'right', color)
    y += 21
  }

  // 1. Header
  c.font = `800 46px ${DISPLAY}`
  const titleW = c.measureText('POKER NIGHT').width
  const x0 = (W - (52 + 12 + titleW)) / 2
  c.drawImage(logo, x0, y, 52, 52)
  text('POKER NIGHT', x0 + 52 + 12, y + 42)
  y += 52 + 26
  center(t('receipt.official'), true, 12)
  y += 6

  // 3. Info
  line(t('receipt.game', { name: s.name }))
  line(t('receipt.when', { date, time }))
  line(t('receipt.currency', { code: s.currency, symbol: sym, buyIn: formatMoney(s.buyInAmount, s.currency, lang) }))
  line(t('receipt.total', { amount: money(s.totalInBank) }), true)
  const rows = receiptRows(s.players)
  line(t('receipt.entries', { players: rows.length, refills: rows.reduce((n, r) => n + r.player.refillCount, 0) }))
  y += 4

  // 4. Players table
  rule()
  font(12, true)
  text(up(t('receipt.colPos')), L, y)
  text(up(t('receipt.colPlayer')), L + 34, y)
  text(up(t('receipt.colEntries')), L + 196, y)
  text(up(t('receipt.colResult')), R, y, 'right')
  y += 12
  rule()
  const { mvp, cashier } = computeAwards(rows)
  rows.forEach((r, i) => {
    font(13)
    text(`${String(i + 1).padStart(2, '0')}.`, L, y)
    font(13, true)
    const badge = (r === mvp ? ' 👑' : '') + (r === cashier ? ' 🏧' : '')
    text(fit(up(r.player.displayName), 150 - c.measureText(badge).width) + badge, L + 34, y)
    font(13)
    text(`${r.entries}x`, L + 196, y)
    const x0 = L + 196 + c.measureText(`${r.entries}x `).width + 2
    for (let k = 0; k < Math.min(r.entries, 5); k++) c.drawImage(logo, x0 + k * 13, y - 10, 11, 11)
    if (r.entries > 5) { font(11, true); text(`+${r.entries - 5}`, x0 + 5 * 13, y, 'left', GREY) }
    font(13, true)
    text(signed(r.net), R, y, 'right', r.net > 0 ? WIN : r.net < 0 ? LOSS : INK)
    y += 24
  })
  y -= 2
  rule()

  // 5. Transfers
  center(`=== ${t('receipt.whoPays')} ===`, true)
  y += 4
  if (s.transfers.length === 0) center(t('receipt.noTransfers'))
  for (const x of s.transfers) leader(`${x.fromDisplayName} 👉 ${x.toDisplayName}`, money(x.amount))
  y += 4

  // 6. Awards
  if (mvp || cashier) {
    rule()
    center(`=== ${t('receipt.awards')} ===`, true)
    y += 4
    if (mvp) line(`🏆 ${t('receipt.mvp', { name: mvp.player.displayName, amount: signed(mvp.net) })}`)
    if (cashier) line(`🏧 ${t('receipt.cashier', { name: cashier.player.displayName, count: cashier.entries, net: signed(cashier.net) })}`)
    y += 4
  }

  // 7. Totals / status
  rule()
  line(t('receipt.total', { amount: money(s.totalInBank) }), true)
  const diff = s.difference ?? 0
  line(diff === 0 ? t('receipt.balanced') : t('receipt.split', { amount: money(Math.abs(diff)) }), true)
  y += 10
  center(t('receipt.thanks'), true, 20)
  y += 8

  // 9. Barcode: widths come from the session id.
  const widths = barcodeWidths(s.id)
  const unit = 280 / widths.reduce((a, b) => a + b, 0)
  let bx = (W - 280) / 2
  widths.forEach((w, i) => {
    if (i % 2 === 0) { c.fillStyle = INK; c.fillRect(bx, y, w * unit, 44) }
    bx += w * unit
  })
  y += 44 + 16
  font(11)
  text(receiptCode(when), W / 2, y, 'center')
  y += 26

  // 10. QR + footer
  const { n, dark } = qrModules(`${origin}/sessions/${s.id}`)
  const qr = 84, m = qr / n
  c.fillStyle = INK
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (dark(r, k)) c.fillRect(L + k * m, y + r * m, Math.ceil(m * 100) / 100 + 0.3, m + 0.3)
  font(11)
  text(t('receipt.madeWith', { host: new URL(origin).host }), R, y + qr / 2 + 4, 'right', GREY)
  y += qr + 28
  return y
}

export async function renderReceipt(s: SessionResponse, t: TFunction, lang: string): Promise<Blob> {
  const [, logo] = await Promise.all([loadFonts(), logoImage()])
  const ctx: Ctx = { s, t, lang, origin: location.origin, logo, now: new Date() }
  const measure = document.createElement('canvas').getContext('2d')!
  const height = Math.ceil(draw(measure, ctx, 0)) + M
  const canvas = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: height * SCALE })
  const c = canvas.getContext('2d')!
  c.scale(SCALE, SCALE)
  draw(c, ctx, height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob failed'))), 'image/png'))
}
