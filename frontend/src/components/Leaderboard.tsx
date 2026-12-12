import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGroupStats } from '../api/queries'
import { formatMoney } from '../lib/money'

export function Leaderboard({ groupId }: { groupId: string }) {
  const { t, i18n } = useTranslation()
  const stats = useGroupStats(groupId)
  const [picked, setPicked] = useState<string | null>(null)

  const all = stats.data ?? []
  if (all.length === 0) return null
  const current = all.find((c) => c.currency === picked) ?? all[0]
  const money = (n: number) => formatMoney(Math.abs(n), current.currency, i18n.language)

  return (
    <section className="stack" aria-labelledby="h-leaderboard">
      <h2 id="h-leaderboard">{t('stats.title')}</h2>
      {all.length > 1 && (
        <div className="segmented" role="group" aria-label={t('stats.currency')}>
          {all.map((c) => (
            <button key={c.currency} type="button" aria-pressed={c.currency === current.currency} onClick={() => setPicked(c.currency)}>
              {c.currency}
            </button>
          ))}
        </div>
      )}
      <p className="muted">{t('stats.games', { count: current.games })}</p>
      <ol className="rows">
        {current.players.map((p, i) => (
          <li key={p.playerId}>
            <span className="label" aria-label={t('stats.rank', { rank: i + 1 })}>{i + 1}</span>
            <div className="grow">
              <span className="player-name">{p.displayName}</span>
              <br />
              <span className="muted">{t('stats.playerGames', { count: p.games })}</span>
            </div>
            <span className={`amount net ${p.net < 0 ? 'loss' : 'win'}`}>{(p.net > 0 ? '+' : p.net < 0 ? '−' : '') + money(p.net)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
