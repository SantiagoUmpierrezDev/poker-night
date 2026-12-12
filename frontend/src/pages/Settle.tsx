import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useCloseSession, useReopenSession, useSession, useSetPaid } from '../api/queries'
import type { SessionResponse } from '../api/types'
import { BackLink } from '../components/BackLink'
import { Header } from '../components/Header'
import { useToast } from '../components/toastContext'
import { formatMoney } from '../lib/money'
import { receiptFilename } from '../lib/receipt'
import { shareReceiptFile } from '../lib/receiptShare'
import { shareOrCopy } from '../lib/share'

// Standalone route: /sessions/:id/settle (redirects to the live game while Open).
export function SettleRoute() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const session = useSession(id)
  if (session.isPending) return <p className="muted">{t('common.loading')}</p>
  if (session.error) return <p role="alert">{t('session.notFound')}</p>
  if (session.data.status === 'Open') return <Navigate to={`/sessions/${id}`} replace />
  return <Settle session={session.data} />
}

export function Settle({ session }: { session: SessionResponse }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const setPaid = useSetPaid(session.id)
  const close = useCloseSession(session.id)
  const reopen = useReopenSession(session.id)
  const money = (n: number) => formatMoney(n, session.currency, i18n.language)
  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n))

  const settled = session.status === 'Settled'
  const results = [...session.players].sort((a, b) => (b.net ?? 0) - (a.net ?? 0))
  const paidCount = session.transfers.filter((x) => x.paidAt !== null).length
  const adjustment = session.difference ?? 0
  const summary = t(adjustment !== 0 ? 'settle.subtitleSplit' : 'settle.subtitleMatch', {
    name: session.name,
    total: money(session.totalInBank),
    difference: money(Math.abs(adjustment)),
  })

  const shareText = [
    session.name,
    '',
    ...results.map((p) => `${p.displayName}: ${signed(p.net ?? 0)}`),
    '',
    ...session.transfers.map((x) => `${x.fromDisplayName} → ${x.toDisplayName}: ${money(x.amount)}`),
  ].join('\n')

  // Receipt PNG (share sheet or download); if it can't be drawn, fall back to the text summary.
  const shareSummary = async () => {
    try {
      const { renderReceipt } = await import('../lib/receiptCanvas')
      const blob = await renderReceipt(session, t, i18n.language)
      const done = await shareReceiptFile(blob, receiptFilename(new Date(session.settledAt ?? Date.now())), { title: session.name, text: shareText })
      if (done === 'downloaded') toast(t('receipt.saved'))
    } catch {
      await shareOrCopy({ title: session.name, text: shareText }, () => toast(t('settle.summaryCopied')), () => toast(t('settle.copyFailed')))
    }
  }

  return (
    <div className="screen">
      <Header title={t('settle.title')} back={<BackLink to={`/groups/${session.groupId}`} />} />
      <p className="muted">{summary}</p>

      <section className="stack" aria-labelledby="s-results">
        <h2 id="s-results">{t('settle.results')}</h2>
        <ul className="rows">
          {results.map((p) => (
            <li key={p.playerId} style={{ justifyContent: 'space-between' }}>
              <span className="player-name">{p.displayName}</span>
              <span className={`amount net ${(p.net ?? 0) < 0 ? 'loss' : 'win'}`}>{signed(p.net ?? 0)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="stack" aria-labelledby="s-transfers">
        <div className="meta">
          <h2 id="s-transfers">{t('settle.whoPays')}</h2>
          <span className="muted">{`${t('settle.transfers', { count: session.transfers.length })}, ${t('settle.paid', { count: paidCount })}`}</span>
        </div>
        <ul className="rows">
          {session.transfers.map((x) => {
            const paid = x.paidAt !== null
            return (
              <li key={x.id} className="flush">
                <label className={`transfer${paid ? ' paid' : ''}`}>
                  <input
                    type="checkbox"
                    className="check"
                    checked={paid}
                    disabled={setPaid.isPending}
                    onChange={() => setPaid.mutate({ transferId: x.id, paid: !paid })}
                  />
                  <span className="grow">
                    {paid ? `${x.fromDisplayName} → ${x.toDisplayName}` : <><strong>{x.fromDisplayName}</strong> → {x.toDisplayName}</>}
                  </span>
                  <span className="amount">{money(x.amount)}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </section>

      {settled && paidCount === 0 && (
        <button
          type="button"
          className="btn link"
          disabled={reopen.isPending}
          onClick={() => {
            if (window.confirm(t('settle.reopenConfirm'))) {
              reopen.mutate(undefined, { onSuccess: () => void navigate(`/sessions/${session.id}/cash-out`) })
            }
          }}
        >
          {t('settle.reopen')}
        </button>
      )}

      <div className="bottom-bar grid2">
        <button type="button" className="btn" onClick={() => void shareSummary()}>
          {t('settle.share')}
        </button>
        {settled ? (
          <button type="button" className="btn primary" disabled={close.isPending} onClick={() => close.mutate()}>{t('settle.close')}</button>
        ) : (
          <span className="badge closed center">{t('status.Closed')}</span>
        )}
      </div>
    </div>
  )
}
