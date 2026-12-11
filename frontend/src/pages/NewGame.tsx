import { useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { ApiError, errorMessage } from '../api/client'
import { useGroup, useStartSession } from '../api/queries'
import type { GroupResponse, PlayerResponse } from '../api/types'
import { BackLink } from '../components/BackLink'
import { Header } from '../components/Header'
import { PlayerPicker } from '../components/PlayerPicker'
import { useToast } from '../components/toastContext'
import type { Currency } from '../lib/money'
import { parseMoney } from '../lib/money'

export function NewGame() {
  const { groupId = '' } = useParams()
  const { t } = useTranslation()
  const group = useGroup(groupId)

  if (group.isPending) return <p className="muted">{t('common.loading')}</p>
  if (group.error) {
    const notFound = group.error instanceof ApiError && group.error.status === 404
    return <p role="alert">{notFound ? t('group.notFound') : errorMessage(group.error, t)}</p>
  }
  return <NewGameForm group={group.data} />
}

function NewGameForm({ group }: { group: GroupResponse }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const start = useStartSession(group.id)
  const [name, setName] = useState(() => {
    const fmt = new Intl.DateTimeFormat(
      i18n.language,
      i18n.language === 'es' ? { day: 'numeric', month: 'numeric' } : { month: 'short', day: 'numeric' },
    )
    return t('newGame.defaultName', { date: fmt.format(new Date()) }) // host's local date: the backend can't know the time zone
  })
  const [buyIn, setBuyIn] = useState(String(group.defaultBuyIn))
  const [currency, setCurrency] = useState<Currency>(group.defaultCurrency)
  const [unlimited, setUnlimited] = useState(group.defaultMaxRefills === null)
  const [refills, setRefills] = useState(group.defaultMaxRefills ?? 5)
  const [selected, setSelected] = useState<PlayerResponse[]>([])

  const amount = parseMoney(buyIn)
  const canStart = selected.length >= 2 && amount !== null && amount > 0 && !start.isPending

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    if (!canStart) return
    start.mutate(
      {
        playerIds: selected.map((p) => p.id),
        name: name.trim() || undefined,
        buyInAmount: amount,
        currency,
        ...(unlimited ? { unlimitedRefills: true } : { maxRefills: refills }),
      },
      {
        onSuccess: (session) => void navigate(`/sessions/${session.id}`),
        onError: (err) => toast(errorMessage(err, t, 'start')),
      },
    )
  }

  return (
    <form className="screen" onSubmit={submit}>
      <Header title={t('newGame.title')} back={<BackLink to={`/groups/${group.id}`} />} />

      <div className="field">
        <label className="label" htmlFor="n-name">{t('newGame.name')}</label>
        <input id="n-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="grid2">
        <div className="field">
          <label className="label" htmlFor="n-buyin">{t('newGame.buyIn')}</label>
          <input id="n-buyin" className="amount" inputMode="decimal" value={buyIn} onChange={(e) => setBuyIn(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="n-cur">{t('newGame.currency')}</label>
          <select id="n-cur" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            <option value="UYU">UYU</option>
            <option value="USD">USD</option>
          </select>
        </div>
      </div>

      <div className="card">
        <div>
          <span className="label" id="n-refills">{t('newGame.maxRefills')}</span>
          <p className="muted">{t('newGame.maxRefillsHint')}</p>
          <label className="row" style={{ minHeight: 44 }}>
            <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
            {t('common.unlimited')}
          </label>
        </div>
        <div className="stepper" role="group" aria-labelledby="n-refills">
          <button type="button" className="btn icon" aria-label={t('home.decrease')} disabled={unlimited || refills <= 0} onClick={() => setRefills(refills - 1)}>−</button>
          <output className="amount" aria-live="polite">{unlimited ? '∞' : refills}</output>
          <button type="button" className="btn icon" aria-label={t('home.increase')} disabled={unlimited || refills >= 50} onClick={() => setRefills(refills + 1)}>+</button>
        </div>
      </div>

      <section className="stack" aria-labelledby="n-players">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="n-players">{t('newGame.players')}</h2>
          <span className="muted">{t('newGame.atTable', { count: selected.length })}</span>
        </div>
        {selected.length > 0 && (
          <ul className="chips">
            {selected.map((p) => (
              <li key={p.id} className="chip selected">
                {p.displayName}
                <button type="button" aria-label={t('newGame.removePlayer', { name: p.displayName })} onClick={() => setSelected(selected.filter((x) => x.id !== p.id))}>×</button>
              </li>
            ))}
          </ul>
        )}
        <PlayerPicker
          groupId={group.id}
          excludeIds={selected.map((p) => p.id)}
          label={t('newGame.addPlayer')}
          onSelect={(p) => setSelected((all) => [...all, p])}
        />
      </section>

      <div className="bottom-bar">
        <button type="submit" className="btn primary big" disabled={!canStart}>{t('newGame.start', { count: selected.length })}</button>
      </div>
    </form>
  )
}
