import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { useDeleteSession, useLateJoin, useRefill, useRemovePlayer, useVoidBuyIn } from '../api/queries'
import type { SessionResponse } from '../api/types'
import { BackLink } from '../components/BackLink'
import { Header } from '../components/Header'
import { PlayerPicker } from '../components/PlayerPicker'
import { useToast } from '../components/toastContext'
import { formatMoney } from '../lib/money'
import { shareOrCopy } from '../lib/share'
import { formatAgo, formatElapsed, useNow } from '../lib/time'

// The first render doesn't animate; any later increase (a local refill or one seen by polling) drops the newest chip.
function RefillChips({ used, max, label }: { used: number; max: number; label: string }) {
  const [state, setState] = useState({ used, drop: -1 })
  if (state.used !== used) setState({ used, drop: used > state.used ? used - 1 : -1 })
  const drop = state.drop
  return (
    <span className="chipstack" role="img" aria-label={label}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`rchip${i < used ? ' filled' : ''}${i === drop ? ' drop' : ''}`} />
      ))}
    </span>
  )
}

export function LiveGame({ session }: { session: SessionResponse }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const now = useNow()
  const refill = useRefill(session.id)
  const voidBuyIn = useVoidBuyIn(session.id)
  const lateJoin = useLateJoin(session.id)
  const removePlayer = useRemovePlayer(session.id)
  const del = useDeleteSession(session.id, session.groupId)
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const lang = i18n.language
  const money = (n: number) => formatMoney(n, session.currency, lang)
  const max = session.maxRefills

  const totalRefills = session.players.reduce((sum, p) => sum + p.refillCount, 0)
  const lastRefill = session.players
    .flatMap((p) => p.buyIns.filter((b) => b.kind === 'Refill').map((b) => ({ ...b, name: p.displayName })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

  const share = () =>
    void shareOrCopy({ title: session.name, url: location.href }, () => toast(t('live.linkCopied')), () => toast(t('live.copyFailed', { url: location.href })))

  return (
    <div className="screen">
      <Header
        title={session.name}
        back={<BackLink to={`/groups/${session.groupId}`} />}
        end={
          <button type="button" className="btn icon" aria-label={t('live.share')} onClick={share}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
            </svg>
          </button>
        }
      />
      <p className="status"><span className="dot" aria-hidden="true" />{t('live.status', { elapsed: formatElapsed(session.startedAt, now) })}</p>

      <section className="bank" aria-label={t('live.bank')}>
        <div>
          <span className="bank-label">{t('live.bank')}</span>
          <span className="amount bank-total" data-testid="bank-total">{money(session.totalInBank)}</span>
          <div className="bank-buyin">{t('live.buyInAmount', { amount: money(session.buyInAmount) })}</div>
        </div>
        <div className="bank-side">
          <span>{t('live.buyIns', { count: session.players.length })}</span>
          <span>{t('live.refills', { count: totalRefills })}</span>
        </div>
      </section>

      <ul className="rows">
        {session.players.map((p) => {
          const left = max === null ? null : max - p.refillCount
          const warn = left === 1
          const maxed = left !== null && left <= 0
          // Mirrors the API rule: only the initial buy-in, no cash-out, and the game keeps at least 2 players.
          const removable = p.refillCount === 0 && p.cashOutAmount === null && session.players.length > 2
          return (
            <li key={p.playerId} className={warn ? 'warn' : undefined}>
              <div className="grow">
                <div className="row">
                  <span className="player-name">{p.displayName}</span>
                  {removable && (
                    <button
                      type="button"
                      className="btn icon sm ghost"
                      aria-label={t('live.removePlayer', { name: p.displayName })}
                      disabled={removePlayer.isPending}
                      onClick={() => { if (window.confirm(t('live.removePlayerConfirm', { name: p.displayName }))) removePlayer.mutate(p.playerId) }}
                    >
                      ×
                    </button>
                  )}
                  {warn && <span className="badge-inline">{t('live.oneLeft')}</span>}
                  {maxed && <span className="badge-inline">{t('live.maxReached')}</span>}
                </div>
                <div className="row" style={{ marginTop: 6 }}>
                  <span className="amount">{money(p.totalBuyIn)}</span>
                  {max === null ? (
                    <span className="refills-unlimited"><span className="rchip filled" aria-hidden="true" /><span className="amount">×{p.refillCount}</span></span>
                  ) : (
                    <RefillChips used={p.refillCount} max={max} label={t('live.refillsUsed', { used: p.refillCount, max, count: max })} />
                  )}
                </div>
              </div>
              <button type="button" className="btn refill-btn" disabled={refill.isPending} onClick={() => refill.mutate(p.playerId)}>
                {t('live.refill')}
              </button>
            </li>
          )
        })}
      </ul>

      {adding ? (
        <div className="stack">
          <PlayerPicker
            groupId={session.groupId}
            excludeIds={session.players.map((p) => p.playerId)}
            label={t('live.latePlayer')}
            busy={lateJoin.isPending}
            onSelect={(p) => lateJoin.mutate(p.id, { onSuccess: () => setAdding(false) })}
          />
          <button type="button" className="btn" onClick={() => setAdding(false)}>{t('common.cancel')}</button>
        </div>
      ) : (
        <button type="button" className="btn dashed" onClick={() => setAdding(true)}>{t('live.addLate')}</button>
      )}

      <button
        type="button"
        className="btn link"
        disabled={del.isPending}
        onClick={() => {
          if (window.confirm(t('live.deleteConfirm'))) del.mutate(undefined, { onSuccess: () => void navigate(`/groups/${session.groupId}`) })
        }}
      >
        {t('live.delete')}
      </button>

      <div className="bottom-bar">
        {lastRefill && (
          <div className="undo-bar">
            <span>{t('live.last', { name: lastRefill.name, ago: formatAgo(lastRefill.createdAt, now, lang) })}</span>
            <button type="button" className="btn" disabled={voidBuyIn.isPending} onClick={() => voidBuyIn.mutate(lastRefill.id)}>{t('live.undo')}</button>
          </div>
        )}
        <Link to={`/sessions/${session.id}/cash-out`} className="btn cta big">{t('live.endGame')}</Link>
      </div>
    </div>
  )
}
