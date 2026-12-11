import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} className="btn icon" aria-label={t('common.back')}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
    </Link>
  )
}
