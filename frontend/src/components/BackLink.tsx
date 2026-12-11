import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} className="btn icon" aria-label={t('common.back')}>
      <span aria-hidden="true">←</span>
    </Link>
  )
}
