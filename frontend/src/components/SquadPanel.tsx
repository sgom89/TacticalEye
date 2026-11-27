import { useEffect, useState } from 'react'
import { api } from '../api'
import type { FmSquadOverview, FmSquadPlayer } from '../types'
import Collapsible from './Collapsible'
import ErrorNote from './ErrorNote'
import Skeleton from './Skeleton'

function availabilityChip(player: FmSquadPlayer) {
  const status = player.availability.status
  if (status === 'injury_reported') {
    return { label: 'Lesión', tone: 'amber' as const }
  }
  if (status === 'suspension_reported') {
    return { label: 'Suspensión', tone: 'rose' as const }
  }
  if (status !== 'available' && status !== 'unknown') {
    return { label: player.availability.reason || 'Baja', tone: 'amber' as const }
  }
  return null
}

function PlayerRow({ player }: { player: FmSquadPlayer }) {
  const chip = availabilityChip(player)
  const load = player.load_index
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-white/5 py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-slate-500">
            {player.shirt ?? '—'}
          </span>
          <span className="truncate text-xs font-semibold text-slate-100">{player.name}</span>
          {player.position && (
            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-400">
              {player.position}
            </span>
          )}
          {chip && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                chip.tone === 'rose'
                  ? 'bg-rose-400/10 text-rose-200'
                  : 'bg-amber-400/10 text-amber-200'
              }`}
            >
              {chip.label}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-7 text-[10px] tabular-nums text-slate-500">
          <span>{player.season_minutes != null ? `${player.season_minutes} min` : 'Sin minutos'}</span>
          <span>{player.appearances} partidos</span>
          <span>{player.average_minutes.toFixed(0)} min/partido</span>
          <span className={player.yellow_cards >= 4 ? 'text-amber-200' : ''}>
            {player.yellow_cards} amarillas
          </span>
          {player.red_cards > 0 && <span className="text-rose-300">{player.red_cards} rojas</span>}
        </div>
      </div>
      <div className="w-24 shrink-0 text-right">
        <div className="text-[10px] tabular-nums text-slate-400">
          {load != null ? `${load}% carga` : '—'}
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full ${
              (load ?? 0) >= 90
                ? 'bg-gradient-to-r from-amber-500 to-rose-400'
                : 'bg-gradient-to-r from-cyan-500 to-emerald-300'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, load ?? 0))}%` }}
          />
        </div>
      </div>
    </div>
  )
}

export default function SquadPanel({
  league,
  season,
  team,
}: {
  league: string
  season: string
  team: { team_id: number; team: string }
}) {
  const requestKey = `${league}|${season}|${team.team_id}`
  const [result, setResult] = useState<{
    key: string
    report?: FmSquadOverview
    error?: string
  } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const current = result?.key === requestKey ? result : null
  const report = current?.report ?? null
  const error = current?.error ?? null
  const loading = !current

  useEffect(() => {
    let cancelled = false
    api
      .fotmobSquadOverview(league, season, team.team_id)
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, report: data })
      })
      .catch((reason) => {
        if (!cancelled) setResult({ key: requestKey, error: String(reason) })
      })
    return () => {
      cancelled = true
    }
  }, [league, season, team.team_id, requestKey, attempt])

  function retry() {
    setResult(null)
    setAttempt((value) => value + 1)
  }

  const unavailable = report
    ? report.groups
        .flatMap((group) => group.players)
        .filter(
          (player) =>
            player.availability.status !== 'available' &&
            player.availability.status !== 'unknown',
        )
    : []

  return (
    <Collapsible
      title="Panel de mi plantilla"
      kicker="Disponibilidad y carga"
      tone="cyan"
      subtitle="Minutos de temporada, carga relativa, tarjetas y bajas de toda la plantilla para decidir quién necesita descanso o menos minutos."
      meta={
        report ? (
          <span className="mt-2 inline-flex flex-col rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-left">
            <span className="text-[10px] uppercase tracking-wide text-slate-500">
              {report.matches_played} partidos jugados
            </span>
            <span className="mt-0.5 text-sm font-semibold text-white">
              {report.team.name}
            </span>
            {unavailable.length > 0 && (
              <span className="mt-0.5 text-[10px] text-amber-200">
                {unavailable.length} jugador{unavailable.length > 1 ? 'es' : ''} de baja
              </span>
            )}
          </span>
        ) : undefined
      }
    >
      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {error && (
        <ErrorNote onRetry={retry}>No se pudo cargar la plantilla: {error}</ErrorNote>
      )}

      {report && (
        <>
          {unavailable.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-2">
              {unavailable.map((player) => (
                <p key={player.id} className="text-[10px] leading-relaxed text-amber-100/80">
                  <strong>{player.name}:</strong> {player.availability.reason || 'estado reportado'}
                  {player.availability.expected_return
                    ? ` · regreso previsto ${player.availability.expected_return}`
                    : ''}
                </p>
              ))}
            </div>
          )}
          <div className="grid min-w-0 gap-3 xl:grid-cols-2">
            {report.groups.map((group) => (
              <div key={group.key} className="surface min-w-0 rounded-xl border border-white/10 p-3">
                <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {group.title}
                </h4>
                <div>
                  {group.players.map((player) => (
                    <PlayerRow key={player.id} player={player} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="surface rounded-lg border border-white/5 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
            {report.method_note}
          </p>
        </>
      )}
    </Collapsible>
  )
}
