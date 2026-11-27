import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { useCollapseControl } from '../collapse'

type Tone = 'default' | 'emerald' | 'cyan' | 'violet' | 'amber' | 'rose'

const TONE_BORDER: Record<Tone, string> = {
  default: 'border-white/10',
  emerald: 'border-emerald-400/20',
  cyan: 'border-cyan-400/20',
  violet: 'border-violet-400/20',
  amber: 'border-amber-400/20',
  rose: 'border-rose-400/20',
}

const TONE_KICKER: Record<Tone, string> = {
  default: 'text-slate-400',
  emerald: 'text-emerald-300',
  cyan: 'text-cyan-300',
  violet: 'text-violet-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
}

/** Sección desplegable reutilizable. Cerrada por defecto; el contenido se oculta pero sigue montado. */
export default function Collapsible({
  title,
  subtitle,
  kicker,
  meta,
  actions,
  tone = 'default',
  defaultOpen = false,
  className = '',
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  kicker?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  tone?: Tone
  defaultOpen?: boolean
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()

  // Obedece a los controles globales «Expandir todo» / «Colapsar todo».
  // Ajuste durante el render (patrón recomendado) al cambiar la señal global.
  const control = useCollapseControl()
  const epoch = control?.signal.epoch ?? 0
  const [appliedEpoch, setAppliedEpoch] = useState(epoch)
  if (epoch !== appliedEpoch) {
    setAppliedEpoch(epoch)
    const command = control?.signal.value ?? null
    if (command !== null) setOpen(command)
  }

  return (
    <section className={`glass ${TONE_BORDER[tone]} min-w-0 overflow-hidden rounded-2xl ${className}`}>
      <div className="flex items-start gap-3 p-4">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={id}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <span
            aria-hidden
            className={`mt-0.5 shrink-0 text-[10px] text-slate-400 transition-transform ${
              open ? 'rotate-90' : ''
            }`}
          >
            ▶
          </span>
          <span className="min-w-0 flex-1">
            {kicker && (
              <span
                className={`block text-[11px] font-semibold uppercase tracking-[0.15em] ${TONE_KICKER[tone]}`}
              >
                {kicker}
              </span>
            )}
            <span className="mt-0.5 block text-base font-bold text-white">{title}</span>
            {subtitle && (
              <span className="mt-1 block text-xs leading-relaxed text-slate-400">{subtitle}</span>
            )}
            {meta}
          </span>
        </button>
        {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
      </div>

      <div
        id={id}
        className={`collapsible-body space-y-3 px-4 pb-4 ${open ? '' : 'hidden'}`}
      >
        {children}
      </div>
    </section>
  )
}
