import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api/client'
import { useCreatePlayer, usePlayers } from '../api/queries'
import type { PlayerResponse } from '../api/types'

// Rendered inside forms, so it avoids <form> itself. Type to filter group players not yet at the table, or add a brand-new player to the group.
export function PlayerPicker({ groupId, excludeIds, label, onSelect, busy = false }: {
  groupId: string
  excludeIds: string[]
  label: string
  onSelect: (player: PlayerResponse) => void
  busy?: boolean
}) {
  const { t } = useTranslation()
  const players = usePlayers(groupId)
  const createPlayer = useCreatePlayer(groupId)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  const name = text.trim()

  const available = (players.data ?? []).filter((p) => !p.archived && !excludeIds.includes(p.id))
  const suggestions = name === '' ? available : available.filter((p) => p.displayName.toLowerCase().includes(name.toLowerCase()))

  const pick = (p: PlayerResponse) => {
    onSelect(p)
    setText('')
    setNotice('')
    createPlayer.reset()
  }

  const submit = () => {
    if (name === '') return
    const match = (players.data ?? []).find((p) => p.displayName.toLowerCase() === name.toLowerCase())
    if (match?.archived) return setNotice(t('picker.archived', { name: match.displayName }))
    if (match && excludeIds.includes(match.id)) return setNotice(t('picker.atTable', { name: match.displayName }))
    if (match) return pick(match)
    createPlayer.mutate({ displayName: name }, { onSuccess: pick })
  }

  return (
    <div className="stack">
      <div className="row">
        <input
          className="input grow"
          aria-label={label}
          placeholder={label}
          value={text}
          maxLength={50}
          autoComplete="off"
          onChange={(e) => { setText(e.target.value); setNotice(''); createPlayer.reset() }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
        />
        <button type="button" className="btn icon primary" onClick={submit} aria-label={t('picker.add')} disabled={name === '' || createPlayer.isPending || busy}>+</button>
      </div>
      {notice && <p className="error" role="alert">{notice}</p>}
      {createPlayer.error && <p className="error" role="alert">{errorMessage(createPlayer.error, t, 'player')}</p>}
      {suggestions.length > 0 && (
        <ul className="chips" aria-label={t('picker.suggestions')}>
          {suggestions.map((p) => (
            <li key={p.id}>
              <button type="button" className="chip" disabled={busy} onClick={() => pick(p)}>+ {p.displayName}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
