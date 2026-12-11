import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useGroup, useSession } from '../api/queries'
import { addMyGroup } from '../lib/myGroups'
import { LiveGame } from './LiveGame'
import { Settle } from './Settle'

// /sessions/:id shows the live game while Open and the settle screen afterwards.
export function Session() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const session = useSession(id)
  const group = useGroup(session.data?.groupId ?? '')

  useEffect(() => {
    if (group.data) addMyGroup({ id: group.data.id, name: group.data.name })
  }, [group.data])

  if (session.isPending) return <p className="muted">{t('common.loading')}</p>
  if (session.error) return <p role="alert">{t('session.notFound')}</p>
  return session.data.status === 'Open' ? <LiveGame session={session.data} /> : <Settle session={session.data} />
}
