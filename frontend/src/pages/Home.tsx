import { useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { errorMessage } from '../api/client'
import { useCreateGroup } from '../api/queries'
import type { Currency } from '../lib/money'
import { parseMoney } from '../lib/money'
import { addMyGroup, getMyGroups, removeMyGroup } from '../lib/myGroups'
import { Header } from '../components/Header'
import { Logo } from '../components/Logo'
import { useToast } from '../components/toastContext'

export function Home() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const createGroup = useCreateGroup()
  const [groups, setGroups] = useState(getMyGroups)
  const [name, setName] = useState('')
  const [buyIn, setBuyIn] = useState('100')
  const [refills, setRefills] = useState(5)
  const [unlimited, setUnlimited] = useState(false)
  const [currency, setCurrency] = useState<Currency>('UYU')

  const amount = parseMoney(buyIn)
  const valid = name.trim() !== '' && amount !== null

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    if (!valid) return
    createGroup.mutate(
      { name: name.trim(), defaultBuyIn: amount, defaultMaxRefills: unlimited ? null : refills, defaultCurrency: currency },
      {
        onSuccess: (group) => {
          addMyGroup({ id: group.id, name: group.name })
          void navigate(`/groups/${group.id}`)
        },
        onError: (err) => toast(errorMessage(err, t)),
      },
    )
  }

  return (
    <>
      <Header title={<span className="brand"><Logo size={36} /><span>{t('app.title')}</span></span>} tools />
      <h2>{t('home.title')}</h2>

      {groups.length === 0 ? (
        <p className="muted">{t('home.empty')}</p>
      ) : (
        <ul className="rows">
          {groups.map((g) => (
            <li key={g.id}>
              <Link to={`/groups/${g.id}`} className="row-link">
                <span className="player-name">{g.name}</span>
                <span aria-hidden="true">›</span>
              </Link>
              <button
                type="button"
                className="btn icon ghost"
                aria-label={t('home.removeGroup', { name: g.name })}
                onClick={() => {
                  removeMyGroup(g.id)
                  setGroups(getMyGroups())
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="form" onSubmit={submit}>
        <h2>{t('home.newGroup')}</h2>
        <div className="field">
          <label className="label" htmlFor="g-name">{t('home.name')}</label>
          <input id="g-name" value={name} maxLength={50} required onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="g-buyin">{t('home.defaultBuyIn')}</label>
          <input id="g-buyin" className="amount" inputMode="decimal" value={buyIn} onChange={(e) => setBuyIn(e.target.value)} />
        </div>
        <div className="field">
          <span className="label" id="g-refills">{t('home.maxRefills')}</span>
          <div className="stepper" role="group" aria-labelledby="g-refills">
            <button type="button" className="btn icon" aria-label={t('home.decrease')} disabled={unlimited || refills <= 0} onClick={() => setRefills(refills - 1)}>−</button>
            <output className="amount" aria-live="polite">{unlimited ? '∞' : refills}</output>
            <button type="button" className="btn icon" aria-label={t('home.increase')} disabled={unlimited || refills >= 50} onClick={() => setRefills(refills + 1)}>+</button>
            <label className="row" style={{ minHeight: 44, marginLeft: 8 }}>
              <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
              {t('common.unlimited')}
            </label>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="g-cur">{t('home.currency')}</label>
          <select id="g-cur" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            <option value="UYU">UYU</option>
            <option value="USD">USD</option>
          </select>
        </div>
        <button type="submit" className="btn primary" disabled={!valid || createGroup.isPending}>
          {createGroup.isPending ? t('home.creating') : t('home.create')}
        </button>
      </form>
    </>
  )
}
