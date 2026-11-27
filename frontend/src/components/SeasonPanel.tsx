import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import type {
  FmCompetition,
  FmMatch,
  FmMatchDetail,
  FmTable,
  FmTeamRow,
} from '../types'
import MatchDetail from './MatchDetail'
import ErrorNote from './ErrorNote'
import Skeleton from './Skeleton'
import { readParam, useUrlState, writeParam } from '../urlState'
import { useT } from '../i18n'

const ACCENT = '#38bdf8'

function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

interface Metric {
  label: string
  value: number
  avg: number
}

function MetricBar({ metric, max }: { metric: Metric; max: number }) {
  const t = useT()
  const pct = max > 0 ? Math.max(0, Math.min(100, (metric.value / max) * 100)) : 0
  const avgPct = max > 0 ? Math.max(0, Math.min(100, (metric.avg / max) * 100)) : 0
  return (
    <div className="min-w-0 text-xs">
      <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-slate-400">{metric.label}</span>
        <span className="shrink-0 font-semibold text-white">
          {metric.value}
          <span className="ml-1 font-normal text-slate-500">{t('(media {avg})', { avg: metric.avg })}</span>
        </span>
      </div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: ACCENT }} />
        <div
          className="absolute top-0 h-full w-0.5 bg-slate-300/80"
          style={{ left: `${avgPct}%` }}
          title={t('media de la liga')}
        />
      </div>
    </div>
  )
}

function TeamProfile({ row, table }: { row: FmTeamRow; table: FmTable }) {
  const t = useT()
  const avg = table.averages
  const max = (key: keyof FmTeamRow) =>
    Math.max(...table.teams.map((t) => Number(t[key] ?? 0)), 1)

  const metrics: Array<{ key: keyof FmTeamRow; label: string }> = [
    { key: 'pts', label: t('Puntos') },
    { key: 'gf', label: t('Goles a favor') },
    { key: 'ga', label: t('Goles en contra') },
    { key: 'gd', label: t('Diferencia de goles') },
    { key: 'w', label: t('Victorias') },
  ]

  return (
    <div className="glass min-w-0 overflow-hidden rounded-2xl p-4">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: ACCENT }} />
        <h3 className="min-w-0 truncate text-lg font-bold text-white">{row.team}</h3>
        <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-sm font-semibold text-white">
          {t('{pos}º · {pts} pts', { pos: row.pos, pts: row.pts })}
        </span>
      </div>
      <div className="space-y-3">
        {metrics.map((m) => (
          <MetricBar
            key={m.label}
            metric={{
              label: m.label,
              value: Number(row[m.key] ?? 0),
              avg: Number(avg[m.key] ?? 0),
            }}
            max={max(m.key)}
          />
        ))}
      </div>
    </div>
  )
}

interface LoadError {
  message: string
  retry?: () => void
}

/** Vista "Temporada actual": clasificación, perfil de equipo y mapa de tiros (FotMob). */
export default function SeasonPanel() {
  const t = useT()
  const [comps, setComps] = useState<FmCompetition[]>([])
  const [league, setLeague] = useUrlState('league', '')
  const [season, setSeason] = useUrlState('season', '')
  const [table, setTable] = useState<FmTable | null>(null)
  const [selected, setSelected] = useState<FmTeamRow | null>(null)
  const [matches, setMatches] = useState<FmMatch[]>([])
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null)
  const [detail, setDetail] = useState<FmMatchDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMatch, setLoadingMatch] = useState(false)
  const [error, setError] = useState<LoadError | null>(null)

  const leagues = useMemo(
    () => Array.from(new Map(comps.map((c) => [c.league, c.name])).entries()),
    [comps],
  )
  const seasons = useMemo(() => Array.from(new Set(comps.map((c) => c.season))), [comps])

  async function loadTable(lg: string, se: string) {
    setLoading(true)
    setError(null)
    setSelected(null)
    setMatches([])
    setSelectedMatch(null)
    setDetail(null)
    try {
      const result = await api.fotmobTable(lg, se)
      setTable(result)
      // Restaura el equipo guardado en la URL, si sigue en la tabla.
      const wantedTeam = readParam('team')
      if (wantedTeam) {
        const row = result.teams.find((t) => String(t.team_id) === wantedTeam)
        if (row) await selectTeam(row, lg, se)
      }
    } catch (e) {
      setError({ message: String(e), retry: () => void loadTable(lg, se) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    api
      .fotmobCompetitions()
      .then((cs) => {
        setComps(cs)
        // Respeta liga y temporada de la URL; si no, la competición actual.
        const fromUrl = cs.find(
          (c) => c.league === readParam('league') && c.season === readParam('season'),
        )
        const first = fromUrl ?? cs.find((c) => c.current) ?? cs[0]
        if (first) {
          setLeague(first.league)
          setSeason(first.season)
          void loadTable(first.league, first.season)
        }
      })
      .catch((e) => setError({ message: String(e) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function selectTeam(row: FmTeamRow, lg = league, se = season) {
    const wantedMatch = readParam('match')
    setSelected(row)
    setSelectedMatch(null)
    setDetail(null)
    writeParam('team', row.team_id)
    writeParam('match', null)
    try {
      const ms = (await api.fotmobMatches(lg, se, row.team_id)).filter(
        (m) => m.started || m.finished,
      )
      setMatches(ms)
      if (wantedMatch) {
        const match = ms.find((item) => String(item.match_id) === wantedMatch)
        if (match) await selectMatch(match)
      }
    } catch (e) {
      setError({ message: String(e), retry: () => void selectTeam(row, lg, se) })
    }
  }

  async function selectMatch(m: FmMatch) {
    setSelectedMatch(m.match_id)
    writeParam('match', m.match_id)
    setLoadingMatch(true)
    setError(null)
    try {
      setDetail(await api.fotmobMatch(m.match_id))
    } catch (e) {
      setError({ message: String(e), retry: () => void selectMatch(m) })
    } finally {
      setLoadingMatch(false)
    }
  }

  return (
    <div className="glass w-full min-w-0 overflow-hidden rounded-2xl p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Liga')}
          </span>
          <select
            value={league}
            onChange={(e) => {
              writeParam('team', null)
              writeParam('match', null)
              setLeague(e.target.value)
              void loadTable(e.target.value, season)
            }}
            className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60"
          >
            {leagues.map(([slug, name]) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Temporada')}
          </span>
          <select
            value={season}
            onChange={(e) => {
              writeParam('team', null)
              writeParam('match', null)
              setSeason(e.target.value)
              void loadTable(league, e.target.value)
            }}
            className="field w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60"
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s.replace('-', '/')}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-6 w-full" />
          ))}
        </div>
      )}
      {error && (
        <ErrorNote className="mt-4" onRetry={error.retry}>
          {error.message}
        </ErrorNote>
      )}

      {table && !loading && (
        <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">{t('Equipo')}</th>
                  <th className="py-2 pr-2 text-center">{t('PJ')}</th>
                  <th className="py-2 pr-2 text-center">{t('G', undefined, 'table')}</th>
                  <th className="py-2 pr-2 text-center">{t('E')}</th>
                  <th className="py-2 pr-2 text-center">{t('P')}</th>
                  <th className="py-2 pr-2 text-center">{t('GF')}</th>
                  <th className="py-2 pr-2 text-center">{t('GC')}</th>
                  <th className="py-2 pr-2 text-center">{t('DG')}</th>
                  <th className="py-2 text-center">{t('Pts')}</th>
                </tr>
              </thead>
              <tbody>
                {table.teams.map((t) => {
                  const active = selected?.team_id === t.team_id
                  return (
                    <tr
                      key={t.team_id}
                      onClick={() => void selectTeam(t)}
                      className={`cursor-pointer border-t border-white/5 transition hover:bg-white/5 ${
                        active ? 'bg-emerald-400/10' : ''
                      }`}
                    >
                      <td className="py-1.5 pr-2 text-slate-400">{t.pos}</td>
                      <td className="py-1.5 pr-2 font-medium text-white">{t.team}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.played}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.w}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.d}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.l}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.gf}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.ga}</td>
                      <td className="py-1.5 pr-2 text-center text-slate-300">{t.gd}</td>
                      <td className="py-1.5 text-center font-bold text-white">{t.pts}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-500">
              {t('Pulsa un equipo para ver su perfil y sus partidos.')}
            </p>
          </div>

          <div className="min-w-0 space-y-4">
            {selected ? (
              <>
                <TeamProfile row={selected} table={table} />
                <div className="glass min-w-0 overflow-hidden rounded-2xl p-4">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {t('Partidos jugados')}
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {matches.length === 0 && (
                      <span className="text-sm text-slate-500">{t('Sin partidos jugados.')}</span>
                    )}
                    {matches.map((m) => {
                      const active = selectedMatch === m.match_id
                      return (
                        <button
                          key={m.match_id}
                          onClick={() => void selectMatch(m)}
                          className={`min-w-[190px] shrink-0 rounded-xl border px-3 py-2 text-left transition ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-400/10'
                              : 'border-white/10 bg-white/[0.02] hover:bg-white/5'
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
              </>
            ) : (
              <div className="flex h-full min-h-[200px] items-center justify-center rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">
                {t('Selecciona un equipo de la tabla para ver su perfil y sus partidos.')}
              </div>
            )}
          </div>
        </div>
      )}

      {selected && (
        <div className={`mt-4 min-w-0 ${loadingMatch ? 'opacity-60 transition' : ''}`}>
          {detail ? (
            <MatchDetail data={detail} />
          ) : loadingMatch ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : (
            <div className="flex min-h-[120px] items-center justify-center rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">
              {t('Pulsa un partido para ver highlights, estadísticas, jugadores y mapa de tiros.')}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
