import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../api'
import type { AiStatus } from '../types'
import { useT } from '../i18n'
import Collapsible from './Collapsible'
import ErrorNote from './ErrorNote'

/** Quita marcas de markdown que el modelo pueda colar. */
function clean(line: string) {
  return line.replace(/\*\*/g, '').replace(/`/g, '').trim()
}

/** Renderiza el plan (títulos con «#» y viñetas con «-») sin dependencias extra. */
function PlanText({ text }: { text: string }) {
  const nodes: ReactNode[] = []
  let bullets: string[] = []

  const flush = (key: string) => {
    if (!bullets.length) return
    const items = bullets
    bullets = []
    nodes.push(
      <ul key={`ul-${key}`} className="mt-1.5 space-y-1">
        {items.map((item, index) => (
          <li key={index} className="flex gap-2 text-xs leading-relaxed text-slate-300">
            <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-emerald-400/70" />
            <span>{item}</span>
          </li>
        ))}
      </ul>,
    )
  }

  text.split('\n').forEach((raw, index) => {
    const line = clean(raw)
    if (!line) {
      flush(`b${index}`)
      return
    }
    if (line.startsWith('#')) {
      flush(`h${index}`)
      nodes.push(
        <h4 key={`h${index}`} className="mt-4 text-sm font-bold text-white first:mt-0">
          {line.replace(/^#+\s*/, '')}
        </h4>,
      )
      return
    }
    if (/^[-*•]\s+/.test(line)) {
      bullets.push(line.replace(/^[-*•]\s+/, ''))
      return
    }
    flush(`p${index}`)
    nodes.push(
      <p key={`p${index}`} className="mt-1 text-xs leading-relaxed text-slate-300">
        {line}
      </p>,
    )
  })
  flush('end')

  return <div>{nodes}</div>
}

export default function MatchPlanPanel({
  league,
  season,
  team,
  limit,
}: {
  league: string
  season: string
  team: { team_id: number; team: string }
  limit: number
}) {
  const t = useT()
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [plan, setPlan] = useState('')
  const [meta, setMeta] = useState<{ model: string; elapsed: number; cached: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .aiStatus()
      .then((status) => {
        if (!cancelled) setAi(status)
      })
      .catch(() => {
        if (!cancelled) setAi(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  async function generate(force = false) {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setPhase('loading')
    setError(null)
    setPlan('')
    setMeta(null)
    try {
      await api.fotmobMatchPlanStream(
        league,
        season,
        team.team_id,
        limit,
        {
          signal: controller.signal,
          onMeta: (info) => setMeta({ model: info.model, elapsed: 0, cached: info.cached }),
          onDelta: (text) => setPlan((prev) => prev + text),
          onDone: (info) => {
            setMeta({ model: info.model, elapsed: info.elapsed_ms, cached: info.cached })
            setPhase('done')
          },
        },
        force,
      )
      // Si el evento «done» se perdiera por un corte de conexión, cerramos igualmente
      // para no dejar el panel en «Redactando…».
      setPhase((prev) => (prev === 'loading' ? 'done' : prev))
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : String(reason))
      setPhase('error')
    }
  }

  const aiUnavailable = ai !== null && !(ai.available && ai.model_installed)

  return (
    <Collapsible
      title={t('Plan de partido con IA')}
      kicker={t('Estrategia del analista')}
      tone="violet"
      subtitle={t('El analista IA lee los patrones de tu equipo y del rival ya calculados y propone una estrategia para el partido. Solo interpreta los datos disponibles; no inventa cifras.')}
      meta={
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400">
            {meta?.model ?? ai?.model ?? t('modelo local')}
          </span>
          <span
            className="inline-flex items-center gap-1 rounded bg-amber-300/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200/90"
            title={t('Esta función usa un modelo de IA local (Ollama): solo funciona cuando ejecutas la app en tu propio equipo, no en la versión publicada en la web.')}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-2.5 w-2.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            {t('Solo en tu ordenador con Ollama')}
          </span>
        </div>
      }
      actions={
        <button
          type="button"
          onClick={() => void generate(Boolean(plan))}
          disabled={phase === 'loading' || aiUnavailable}
          className="no-print rounded-xl border border-violet-400/30 bg-violet-400/10 px-3 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-400/20 disabled:opacity-50"
        >
          {phase === 'loading' ? t('Redactando…') : plan ? t('Volver a generar') : t('Generar plan de partido')}
        </button>
      }
    >
      {aiUnavailable && (
        <p className="rounded-lg border border-amber-300/15 bg-amber-300/[0.04] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
          {t('La IA local (Ollama) no está disponible. Ábrela en tu equipo y recarga la página.')}
          {ai && !ai.model_installed ? ` ${t('Instala el modelo con: ollama pull {model}', { model: ai.model })}` : ''}
        </p>
      )}
      {phase === 'loading' && !plan && (
        <div className="surface rounded-lg border border-white/10 px-4 py-6 text-center text-sm text-violet-200">
          {t('Preparando los datos y redactando el plan… El texto aparecerá aquí según se genere.')}
        </div>
      )}
      {error && (
        <ErrorNote onRetry={() => void generate(plan.length > 0)}>
          {t('No se pudo generar el plan: {error}', { error })}
        </ErrorNote>
      )}
      {plan && (
        <div className="surface rounded-lg border border-white/10 p-4">
          <PlanText text={plan} />
          {phase === 'loading' && (
            <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse bg-violet-300/70 align-middle" />
          )}
          {phase !== 'loading' && meta && (
            <p className="mt-3 border-t border-white/5 pt-2 text-[10px] text-slate-500">
              {meta.cached
                ? t('Recuperado de la caché, sin volver a generar')
                : t('Generado con {model} · {seconds} s', { model: meta.model, seconds: (meta.elapsed / 1000).toFixed(1) })}{' '}
              {t('· borrador automático a partir de los datos; revísalo antes de usarlo.')}
            </p>
          )}
        </div>
      )}
    </Collapsible>
  )
}
