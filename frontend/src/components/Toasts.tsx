import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

const ToastContext = createContext<(message: string) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([])

  const show = useCallback((message: string) => {
    const id = Date.now() + Math.random()
    setToasts((all) => [...all, { id, message }])
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 6000)
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts">
        {toasts.map((toast) => (
          <div key={toast.id} role="alert" className="toast">
            <span>{toast.message}</span>
            <button type="button" aria-label={t('common.dismiss')} onClick={() => setToasts((all) => all.filter((x) => x.id !== toast.id))}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}
