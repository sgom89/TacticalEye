import type { Competition, MatchSummary } from '../types'
import { useT } from '../i18n'

interface MatchSelectorProps {
  competitions: Competition[]
  compIndex: number
  onCompChange: (index: number) => void
  teams: string[]
  team: string
  onTeamChange: (team: string) => void
  matches: MatchSummary[]
  selectedMatchId: number | null
  onSelectMatch: (matchId: number) => void
  loadingMatches: boolean
}

function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** Barra de selección: competición, equipo y lista de partidos recientes. */
export default function MatchSelector({
  competitions,
  compIndex,
  onCompChange,
  teams,
  team,
  onTeamChange,
  matches,
  selectedMatchId,
  onSelectMatch,
  loadingMatches,
}: MatchSelectorProps) {
  const t = useT()
  const clubs = competitions
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.type === 'club')
  const internationals = competitions
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.type === 'international')

  return (
    <div className="glass rounded-2xl p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Competición')}
          </span>
          <select
            value={compIndex}
            onChange={(e) => onCompChange(Number(e.target.value))}
            className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60"
          >
            <optgroup label={t('Clubes')}>
              {clubs.map(({ c, i }) => (
                <option key={`${c.competition_id}-${c.season_id}`} value={i}>
                  {c.label}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('Selecciones')}>
              {internationals.map(({ c, i }) => (
                <option key={`${c.competition_id}-${c.season_id}`} value={i}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Equipo')}
          </span>
          <select
            value={team}
            onChange={(e) => onTeamChange(e.target.value)}
            className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60"
          >
            <option value="">{t('Todos los equipos')}</option>
            {teams.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Partidos recientes')}
          </span>
          {loadingMatches && <span className="text-xs text-emerald-400">{t('cargando…')}</span>}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {matches.length === 0 && !loadingMatches && (
            <span className="text-sm text-slate-500">{t('No hay partidos para este filtro.')}</span>
          )}
          {matches.map((m) => {
            const active = m.match_id === selectedMatchId
            return (
              <button
                key={m.match_id}
                onClick={() => onSelectMatch(m.match_id)}
                className={`min-w-[190px] shrink-0 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-emerald-400/70 bg-emerald-400/10'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <div className="mb-1 text-[11px] text-slate-400">{fmtDate(m.date)}</div>
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-white">
                  <span className="truncate">{m.home}</span>
                  <span className="shrink-0 rounded bg-white/10 px-1.5">
                    {m.home_score ?? '-'}–{m.away_score ?? '-'}
                  </span>
                  <span className="truncate text-right">{m.away}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
