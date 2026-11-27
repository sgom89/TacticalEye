import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useT } from './i18n'

/** Señal global: cada incremento de «epoch» ordena a las secciones abrir o cerrar. */
interface CollapseSignal {
  epoch: number
  value: boolean | null
}

interface CollapseControl {
  signal: CollapseSignal
  expandAll: () => void
  collapseAll: () => void
}

const CollapseContext = createContext<CollapseControl | null>(null)

export function CollapseProvider({ children }: { children: ReactNode }) {
  const [signal, setSignal] = useState<CollapseSignal>({ epoch: 0, value: null })
  const expandAll = useCallback(
    () => setSignal((prev) => ({ epoch: prev.epoch + 1, value: true })),
    [],
  )
  const collapseAll = useCallback(
    () => setSignal((prev) => ({ epoch: prev.epoch + 1, value: false })),
    [],
  )
  const value = useMemo(
    () => ({ signal, expandAll, collapseAll }),
    [signal, expandAll, collapseAll],
  )
  return <CollapseContext.Provider value={value}>{children}</CollapseContext.Provider>
}

export function useCollapseControl() {
  return useContext(CollapseContext)
}

/** Controles globales para abrir o cerrar de una vez todas las secciones desplegables. */
export function CollapseControls({ className = '' }: { className?: string }) {
  const control = useCollapseControl()
  const t = useT()
  if (!control) return null
  const button =
    'rounded-lg px-2.5 py-1.5 font-semibold text-slate-400 transition hover:text-slate-200'
  return (
    <div className={`no-print glass inline-flex rounded-xl p-1 text-xs ${className}`}>
      <button type="button" onClick={control.expandAll} className={button}>
        {t('Expandir todo')}
      </button>
      <button type="button" onClick={control.collapseAll} className={button}>
        {t('Colapsar todo')}
      </button>
    </div>
  )
}
