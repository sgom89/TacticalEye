import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import type {
  FmCompetition,
  FmTable,
  FmTeamPatterns,
  FmTeamRow,
} from '../types'
import MatchPreparationPanel from './MatchPreparationPanel'
import TeamPatterns from './TeamPatterns'
import SquadPanel from './SquadPanel'
import ErrorNote from './ErrorNote'
import Skeleton from './Skeleton'
import { readParam, useUrlState, writeParam } from '../urlState'
import { useT } from '../i18n'

function currentSeason(comps: FmCompetition[], league: string) {
  return comps.find((item) => item.league === league && item.current)?.season
    ?? comps.find((item) => item.league === league)?.season
    ?? ''
}

interface LoadError {
  message: string
  retry?: () => void
}

export default function CoachModePanel() {
  const t = useT()
  const [competitions, setCompetitions] = useState<FmCompetition[]>([])
  const [league, setLeague] = useUrlState('league', '')
  const [season, setSeason] = useUrlState('season', '')
  const [table, setTable] = useState<FmTable | null>(null)
  const [team, setTeam] = useState<FmTeamRow | null>(null)
  const [patterns, setPatterns] = useState<FmTeamPatterns | null>(null)
  const [sample, setSample] = useState(10)
  const [loadingCompetitions, setLoadingCompetitions] = useState(true)
  const [loadingTable, setLoadingTable] = useState(false)
  const [loadingPatterns, setLoadingPatterns] = useState(false)
  const [error, setError] = useState<LoadError | null>(null)
  const patternRequest = useRef(0)

  const leagues = useMemo(
    () => Array.from(new Map(competitions.map((c) => [c.league, c.name])).entries()),
    [competitions],
  )
  const seasons = useMemo(
    () => competitions.filter((c) => c.league === league).map((c) => c.season),
    [competitions, league],
  )

  async function loadPatterns(row: FmTeamRow, lg: string, se: string, limit: number) {
    const request = ++patternRequest.current
    setLoadingPatterns(true)
    try {
      const result = await api.fotmobTeamPatterns(lg, se, row.team_id, limit)
      if (request === patternRequest.current) setPatterns(result)
    } catch (e) {
      if (request === patternRequest.current) {
        setError({ message: String(e), retry: () => void loadPatterns(row, lg, se, limit) })
      }
    } finally {
      if (request === patternRequest.current) setLoadingPatterns(false)
    }
  }

  async function selectTeam(row: FmTeamRow, lg = league, se = season) {
    setTeam(row)
    setPatterns(null)
    setError(null)
    writeParam('team', row.team_id)
    void loadPatterns(row, lg, se, sample)
  }

  async function loadTable(lg: string, se: string, autoSelect = true) {
    ++patternRequest.current
    setLoadingTable(true)
    setError(null)
    setTable(null)
    setTeam(null)
    setPatterns(null)
    try {
      const result = await api.fotmobTable(lg, se)
      setTable(result)
      if (autoSelect) {
        // Respeta el equipo guardado en la URL; si no existe, el primero de la tabla.
        const wanted = readParam('team')
        const row = wanted
          ? result.teams.find((item) => String(item.team_id) === wanted)
          : undefined
        const target = row ?? result.teams[0]
        if (target) void selectTeam(target, lg, se)
      }
    } catch (e) {
      setError({ message: String(e), retry: () => void loadTable(lg, se, autoSelect) })
    } finally {
      setLoadingTable(false)
    }
  }

  useEffect(() => {
    api
      .fotmobCompetitions()
      .then((items) => {
        setCompetitions(items)
        const fromUrl = items.find(
          (item) => item.league === readParam('league') && item.season === readParam('season'),
        )
        const first = fromUrl ?? items.find((item) => item.current) ?? items[0]
        if (first) {
          setLeague(first.league)
          setSeason(first.season)
          void loadTable(first.league, first.season)
        }
      })
      .catch((e) => setError({ message: String(e) }))
      .finally(() => setLoadingCompetitions(false))
    // Inicializa la vista una vez al entrar en Modo entrenador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const record = team
    ? t('{w}V · {d}E · {l}D', { w: team.w, d: team.d, l: team.l })
    : ''

  return (
    <div className="min-w-0 space-y-3">
      <section className="glass overflow-hidden rounded-2xl border border-emerald-400/20 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300">
              {t('Espacio de análisis táctico')}
            </div>
            <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">{t('Modo entrenador')}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              {t('Detecta tendencias de ataque, comportamiento defensivo, estructuras usadas y disciplina a partir de partidos reales. Elige equipo y periodo para construir el informe.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {team && table && (
              <div className="surface rounded-xl border border-white/10 px-3 py-2 text-right">
                <div className="text-sm font-bold text-white">{team.pos}. {team.team}</div>
                <div className="text-[11px] text-slate-400">{t('{record} · {pts} pts', { record, pts: team.pts })}</div>
              </div>
            )}
            {team && (
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/20"
              >
                {t('Exportar informe (PDF)')}
              </button>
            )}
          </div>
        </div>

        <div className="grid min-w-0 gap-3 md:grid-cols-3">
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Competición')}</span>
            <select
              value={league}
              disabled={loadingCompetitions || leagues.length === 0}
              onChange={(event) => {
                const nextLeague = event.target.value
                const nextSeason = currentSeason(competitions, nextLeague)
                writeParam('team', null)
                setLeague(nextLeague)
                setSeason(nextSeason)
                setTable(null)
                void loadTable(nextLeague, nextSeason)
              }}
              className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60 disabled:opacity-50"
            >
              {leagues.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Temporada')}</span>
            <select
              value={season}
              disabled={seasons.length === 0}
              onChange={(event) => {
                writeParam('team', null)
                setSeason(event.target.value)
                void loadTable(league, event.target.value)
              }}
              className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60 disabled:opacity-50"
            >
              {seasons.map((item) => <option key={item} value={item}>{item.replace('-', '/')}</option>)}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Equipo')}</span>
            <select
              value={team?.team_id ?? ''}
              disabled={!table || loadingTable}
              onChange={(event) => {
                const row = table?.teams.find((item) => item.team_id === Number(event.target.value))
                if (row) void selectTeam(row)
              }}
              className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60 disabled:opacity-50"
            >
              {table?.teams.map((row) => (
                <option key={row.team_id} value={row.team_id}>{row.pos}. {row.team}</option>
              ))}
              {!table && <option value="">{t('Cargando equipos…')}</option>}
            </select>
          </label>
        </div>

        {table && team && (
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            {[
              [t('Partidos'), team.played],
              [t('Goles a favor'), team.gf],
              [t('Goles concedidos'), team.ga],
              [t('Diferencia'), team.gd > 0 ? `+${team.gd}` : team.gd],
            ].map(([title, value]) => (
              <div key={title} className="surface rounded-lg border border-white/5 px-3 py-2">
                <span className="text-slate-500">{title}</span>
                <strong className="ml-2 text-white">{value}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      {loadingTable && (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-6 w-full" />
          ))}
        </div>
      )}
      {error && (
        <ErrorNote onRetry={error.retry}>{error.message}</ErrorNote>
      )}

      {team && (
        <TeamPatterns
          data={patterns}
          teamName={team.team}
          loading={loadingPatterns}
          limit={sample}
          onLimitChange={(value) => {
            setSample(value)
            void loadPatterns(team, league, season, value)
          }}
        />
      )}

      {team && table && (
        <MatchPreparationPanel
          key={`prep-${league}-${season}-${team.team_id}`}
          league={league}
          season={season}
          team={team}
          limit={sample}
        />
      )}

      {team && table && (
        <SquadPanel
          key={`squad-${league}-${season}-${team.team_id}`}
          league={league}
          season={season}
          team={team}
        />
      )}
    </div>
  )
}
