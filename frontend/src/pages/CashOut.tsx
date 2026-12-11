import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useSession, useSettle } from '../api/queries'
import type { SessionResponse } from '../api/types'
import { BackLink } from '../components/BackLink'
import { Header } from '../components/Header'
import { evenShare, summarizeCashOuts } from '../lib/cashOut'
import { formatMoney } from '../lib/money'

export function CashOut() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const session = useSession(id)
  if (session.isPending) return <p className="muted">{t('common.loading')}</p>
  if (session.error) return <p role="alert">{t('session.notFound')}</p>
  if (session.data.status !== 'Open') return <Navigate to={`/sessions/${id}`} replace />
  return <CashOutForm session={session.data} />
}

function CashOutForm({ session }: { session: SessionResponse }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const settle = useSettle(session.id)
  const players = session.players
  // Seeded once so the 5s background refetch doesn't overwrite what's being typed; keyed by player so a late join shows an empty input.
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(players.filter((p) => p.cashOutAmount !== null).map((p) => [p.playerId, String(p.cashOutAmount)])))
  const inputs = players.map((p) => typed[p.playerId] ?? '')
  const money = (n: number) => formatMoney(n, session.currency, i18n.language)

  const sum = summarizeCashOuts(players.map((p) => p.totalBuyIn), inputs)
  const diff = sum.difference
  const showDiff = sum.complete && diff !== 0

  const submit = (acceptDiscrepancy: boolean) =>
    settle.mutate(
      { cashOuts: players.map((p, i) => ({ playerId: p.playerId, amount: sum.amounts[i] ?? 0 })), acceptDiscrepancy },
      { onSuccess: () => void navigate(`/sessions/${session.id}/settle`) },
    )

  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n))

  return (
    <div className="screen">
      <Header title={t('cashOut.title')} back={<BackLink to={`/sessions/${session.id}`} />} />
      <p className="muted">{t('cashOut.subtitle')}</p>

      <div className="stack">
        <div className="row cols label" aria-hidden="true">
          <span className="grow">{t('cashOut.player')}</span>
          <span className="amount-col">{t('cashOut.leavesWith')}</span>
        </div>
        <div className="rows">
        {players.map((p, i) => (
          <div key={p.playerId} className="row cols">
            <div className="grow">
              <label className="player-name" htmlFor={`cashout-${p.playerId}`}>{p.displayName}</label>
              <div className="muted" id={`cashout-${p.playerId}-hint`}>{t('cashOut.putIn', { amount: money(p.totalBuyIn) })}</div>
            </div>
            <input
              id={`cashout-${p.playerId}`}
              aria-describedby={`cashout-${p.playerId}-hint`}
              className="amount amount-col"
              inputMode="decimal"
              value={inputs[i]}
              aria-invalid={inputs[i] !== '' && sum.amounts[i] === null}
              onChange={(e) => setTyped({ ...typed, [p.playerId]: e.target.value })}
            />
          </div>
        ))}
        </div>
      </div>

      <section className="card summary" aria-label={t('cashOut.summary')}>
        <div className="row"><span className="grow">{t('cashOut.putInTotal')}</span><span className="amount">{money(sum.putIn)}</span></div>
        <div className="row"><span className="grow">{t('cashOut.leavingWith')}</span><span className="amount">{money(sum.leavingWith)}</span></div>
        <hr />
        <div className={`row${diff !== 0 ? ' diff' : ''}`}>
          <strong className="grow">{t('cashOut.difference')}</strong>
          <strong className="amount">{signed(diff)}</strong>
        </div>
      </section>

      {showDiff && (
        <div className="warn-box" role="alert">
          {t(diff < 0 ? 'cashOut.missing' : 'cashOut.extra', { amount: money(Math.abs(diff)), share: money(evenShare(diff, players.length)) })}
        </div>
      )}

      <div className="bottom-bar">
        <button type="button" className="btn primary big" disabled={!sum.complete || diff !== 0 || settle.isPending} onClick={() => submit(false)}>
          {t('cashOut.settle')}
        </button>
        {showDiff && (
          <button type="button" className="btn link" disabled={settle.isPending} onClick={() => submit(true)}>{t('cashOut.settleAnyway')}</button>
        )}
      </div>
    </div>
  )
}
