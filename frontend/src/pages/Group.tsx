import { useEffect, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, errorMessage } from '../api/client'
import { useCreatePlayer, useGroup, useGroupSessions, usePlayers, useRenameGroup } from '../api/queries'
import { BackLink } from '../components/BackLink'
import { Header } from '../components/Header'
import { Leaderboard } from '../components/Leaderboard'
import { useToast } from '../components/toastContext'
import { formatMoney } from '../lib/money'
import { addMyGroup, removeMyGroup } from '../lib/myGroups'
import { shareOrCopy } from '../lib/share'

export function Group() {
  const { groupId = '' } = useParams()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const group = useGroup(groupId)
  const players = usePlayers(groupId)
  const activePlayers = (players.data ?? []).filter((p) => !p.archived)
  const sessions = useGroupSessions(groupId)
  const createPlayer = useCreatePlayer(groupId)
  const [playerName, setPlayerName] = useState('')
  const rename = useRenameGroup(groupId)
  const toast = useToast()
  const [draft, setDraft] = useState<string | null>(null)

  useEffect(() => {
    if (group.data) addMyGroup({ id: group.data.id, name: group.data.name })
  }, [group.data])

  if (group.isPending) return <p className="muted">{t('common.loading')}</p>

  if (group.error) {
    const notFound = group.error instanceof ApiError && group.error.status === 404
    return (
      <>
        <Header title={t('app.title')} tools />
        <p role="alert">{notFound ? t('group.notFound') : errorMessage(group.error, t)}</p>
        {notFound && (
          <button type="button" className="btn" onClick={() => { removeMyGroup(groupId); void navigate('/') }}>
            {t('group.removeFromMine')}
          </button>
        )}
        <Link to="/" className="btn">{t('group.backHome')}</Link>
      </>
    )
  }

  const g = group.data
  const lang = i18n.language
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' })
  const openSession = sessions.data?.find((s) => s.status === 'Open')
  const refills = g.defaultMaxRefills === null ? t('group.unlimitedRefills') : t('group.refills', { count: g.defaultMaxRefills })

  const addPlayer = (e: SubmitEvent) => {
    e.preventDefault()
    if (playerName.trim() === '') return
    createPlayer.mutate({ displayName: playerName.trim() }, { onSuccess: () => setPlayerName('') })
  }

  const stopRenaming = () => { setDraft(null); rename.reset() }
  const saveName = (e: SubmitEvent) => {
    e.preventDefault()
    const name = draft?.trim() ?? ''
    if (name === '') return
    if (name === g.name) return stopRenaming()
    rename.mutate(name, { onSuccess: stopRenaming })
  }
  const url = `${location.origin}/groups/${g.id}`
  const share = () =>
    void shareOrCopy({ title: g.name, text: t('group.shareText', { name: g.name }), url }, () => toast(t('live.linkCopied')), () => toast(t('live.copyFailed', { url })))

  return (
    <>
      <Header
        title={g.name}
        back={<BackLink to="/" />}
        tools
        end={
          <button type="button" className="btn icon" aria-label={t('group.share')} onClick={share}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
            </svg>
          </button>
        }
      />
      {draft === null ? (
        <div className="row">
          <p className="muted grow">{t('group.defaults', { buyIn: formatMoney(g.defaultBuyIn, g.defaultCurrency, lang), refills })}</p>
          <button type="button" className="btn icon sm ghost" aria-label={t('group.rename')} onClick={() => setDraft(g.name)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
          </button>
        </div>
      ) : (
        <form className="row" onSubmit={saveName}>
          <input
            className="input grow"
            aria-label={t('group.renameLabel')}
            value={draft}
            maxLength={50}
            autoFocus
            onChange={(e) => { setDraft(e.target.value); rename.reset() }}
            onKeyDown={(e) => { if (e.key === 'Escape') stopRenaming() }}
          />
          <button type="submit" className="btn primary" disabled={rename.isPending || draft.trim() === ''}>{t('group.save')}</button>
          <button type="button" className="btn" onClick={stopRenaming}>{t('common.cancel')}</button>
        </form>
      )}
      {rename.error && <p className="error" role="alert">{errorMessage(rename.error, t, 'renameGroup')}</p>}

      {openSession && (
        <Link to={`/sessions/${openSession.id}`} className="card accent">
          <span>
            <span className="label">{t('group.openGame')}</span>
            <br />
            <strong>{openSession.name}</strong>
          </span>
          <strong>{t('group.openGameCta')} ›</strong>
        </Link>
      )}

      <Link to={`/groups/${g.id}/new`} className="btn cta">{t('group.newGame')}</Link>

      <Leaderboard groupId={g.id} />

      <section className="stack" aria-labelledby="h-players">
        <h2 id="h-players">{t('group.players')}</h2>
        {players.data && activePlayers.length === 0 && <p className="muted">{t('group.noPlayers')}</p>}
        <ul className="rows">
          {activePlayers.map((p) => (
            <li key={p.id}><span className="player-name">{p.displayName}</span></li>
          ))}
        </ul>
        <form className="row" onSubmit={addPlayer}>
          <input
            className="input grow"
            aria-label={t('group.playerName')}
            placeholder={t('group.playerName')}
            value={playerName}
            maxLength={50}
            onChange={(e) => { setPlayerName(e.target.value); createPlayer.reset() }}
          />
          <button type="submit" className="btn primary" disabled={createPlayer.isPending || playerName.trim() === ''}>
            {t('group.addPlayer')}
          </button>
        </form>
        {createPlayer.error && <p className="error" role="alert">{errorMessage(createPlayer.error, t, 'player')}</p>}
      </section>

      <section className="stack" aria-labelledby="h-history">
        <h2 id="h-history">{t('group.history')}</h2>
        {sessions.data?.length === 0 && <p className="muted">{t('group.noHistory')}</p>}
        <ul className="rows">
          {sessions.data?.map((s) => (
            <li key={s.id}>
              <Link to={`/sessions/${s.id}`} className="row-link">
                <span>
                  <strong>{s.name}</strong>
                  <br />
                  <span className="muted">{date.format(new Date(s.startedAt))}</span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <span className={`badge ${s.status.toLowerCase()}`}>{t(`status.${s.status}`)}</span>
                  <br />
                  <span className="amount">{formatMoney(s.totalInBank, s.currency, lang)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
