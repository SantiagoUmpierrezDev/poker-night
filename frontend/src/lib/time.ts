import { useEffect, useState } from 'react'

export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function formatElapsed(fromIso: string, now: number): string {
  const mins = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60_000))
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`
}

export function formatAgo(fromIso: string, now: number, lang: string): string {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' })
  const mins = Math.floor((now - new Date(fromIso).getTime()) / 60_000)
  if (mins < 1) return rtf.format(0, 'second')
  if (mins < 60) return rtf.format(-mins, 'minute')
  if (mins < 1440) return rtf.format(-Math.floor(mins / 60), 'hour')
  return rtf.format(-Math.floor(mins / 1440), 'day')
}
