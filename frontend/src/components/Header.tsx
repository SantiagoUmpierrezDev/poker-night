import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { setLang, type Lang } from '../i18n'
import { useTheme } from '../lib/useTheme'

function LangControl() {
  const { t, i18n } = useTranslation()
  return (
    <div className="segmented" role="group" aria-label={t('lang.label')}>
      {(['en', 'es'] as Lang[]).map((l) => (
        <button key={l} type="button" aria-pressed={i18n.language === l} onClick={() => void setLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

function ThemeToggle() {
  const { t } = useTranslation()
  const { theme, toggle } = useTheme()
  return (
    <button type="button" className="btn icon" onClick={toggle} aria-label={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        {theme === 'dark' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  )
}

export function Header({ title, back, end, tools }: { title: ReactNode; back?: ReactNode; end?: ReactNode; tools?: boolean }) {
  return (
    <header className="header">
      <div className="row">
        {back}
        <h1>{title}</h1>
      </div>
      {tools && (
        <div className="tools">
          <LangControl />
          <ThemeToggle />
        </div>
      )}
      {end}
    </header>
  )
}
