import type { ReactNode } from 'react'
import { useT } from '../i18n'

/** Aviso de error con acción opcional para volver a intentar la operación fallida. */
export default function ErrorNote({
  children,
  onRetry,
  className = '',
}: {
  children: ReactNode
  onRetry?: () => void
  className?: string
}) {
  const t = useT()
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 ${className}`}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-400/20"
        >
          {t('Reintentar')}
        </button>
      )}
    </div>
  )
}
