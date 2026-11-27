import { useEffect, useState } from 'react'
import { api } from './api'
import { CollapseControls, CollapseProvider } from './collapse'
import MatchSelector from './components/MatchSelector'
import CoachModePanel from './components/CoachModePanel'
import SeasonPanel from './components/SeasonPanel'
import TeamPanel from './components/TeamPanel'
import ErrorNote from './components/ErrorNote'
import { LanguageToggle, useT } from './i18n'
import { ThemeToggle } from './theme'
import type { Analysis, Competition, MatchSummary } from './types'
import { readParam, writeParam } from './urlState'

const HOME_COLOR = '#38bdf8'
const AWAY_COLOR = '#fb7185'

type Mode = 'actual' | 'entrenador' | 'historico'

const MODES: Mode[] = ['actual', 'entrenador', 'historico']

function initialMode(): Mode {
  const param = readParam('mode')
  return MODES.includes(param as Mode) ? (param as Mode) : 'actual'
}

interface LoadError {
  message: string
  retry?: () => void
}

export default function App() {
  const t = useT()
  const [mode, setModeState] = useState<Mode>(initialMode)
  const [competitions, setCompetitions] = useState<Competition[]>([])
  const [compIndex, setCompIndex] = useState(0)
  const [teams, setTeams] = useState<string[]>([])
  const [team, setTeam] = useState('')
  const [matches, setMatches] = useState<MatchSummary[]>([])
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loadingMatches, setLoadingMatches] = useState(false)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [error, setError] = useState<LoadError | null>(null)

  const comp = competitions[compIndex]

  function setMode(next: Mode) {
    setModeState(next)
    writeParam('mode', next)
  }

  async function selectMatch(c: Competition, matchId: number) {
    setSelectedMatchId(matchId)
    setLoadingAnalysis(true)
    setError(null)
    try {
      setAnalysis(await api.analysis(c.competition_id, c.season_id, matchId))
    } catch (e) {
      setError({ message: String(e), retry: () => void selectMatch(c, matchId) })
    } finally {
      setLoadingAnalysis(false)
    }
  }

  async function loadMatches(c: Competition, t: string) {
    setLoadingMatches(true)
    setError(null)
    try {
      const ms = await api.matches(c.competition_id, c.season_id, t || undefined)
      setMatches(ms)
      if (ms.length > 0) {
        await selectMatch(c, ms[0].match_id)
      } else {
        setSelectedMatchId(null)
        setAnalysis(null)
      }
    } catch (e) {
      setError({ message: String(e), retry: () => void loadMatches(c, t) })
    } finally {
      setLoadingMatches(false)
    }
  }

  async function applyCompetition(c: Competition) {
    setTeam('')
    try {
      setTeams(await api.teams(c.competition_id, c.season_id))
    } catch (e) {
      setError({ message: String(e), retry: () => void applyCompetition(c) })
    }
    await loadMatches(c, '')
  }

  async function bootstrap() {
    setError(null)
    try {
      const cs = await api.competitions()
      setCompetitions(cs)
      // Por defecto, la competición de clubes más reciente (van primero en la lista).
      const found = cs.findIndex((c) => c.type === 'club')
      const idx = found >= 0 ? found : 0
      setCompIndex(idx)
      await applyCompetition(cs[idx])
    } catch (e) {
      setError({ message: String(e), retry: () => void bootstrap() })
    }
  }

  useEffect(() => {
    if (mode !== 'historico' || competitions.length > 0) return
    void bootstrap()
    // Se ejecuta al entrar en modo histórico (una sola vez).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  return (
    <CollapseProvider>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
        <header className="mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="bg-gradient-to-r from-emerald-300 via-sky-300 to-emerald-200 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
                TacticalEye
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                {t(
                  'Datos de partido, tendencias tácticas y análisis histórico para preparar mejor cada encuentro.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CollapseControls />
              <LanguageToggle />
              <ThemeToggle />
            </div>
          </div>

          <div className="no-print glass mt-4 inline-flex max-w-full flex-wrap rounded-xl p-1 text-sm">
            {(
              [
                ['actual', t('Temporada actual')],
                ['entrenador', t('Modo entrenador')],
                ['historico', t('Análisis histórico')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setMode(value)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  mode === value
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {mode === 'actual' ? (
          <SeasonPanel />
        ) : mode === 'entrenador' ? (
          <CoachModePanel />
        ) : (
          <>
            <MatchSelector
              competitions={competitions}
              compIndex={compIndex}
              onCompChange={(i) => {
                setCompIndex(i)
                void applyCompetition(competitions[i])
              }}
              teams={teams}
              team={team}
              onTeamChange={(t) => {
                setTeam(t)
                if (comp) void loadMatches(comp, t)
              }}
              matches={matches}
              selectedMatchId={selectedMatchId}
              onSelectMatch={(id) => comp && void selectMatch(comp, id)}
              loadingMatches={loadingMatches}
            />

            {error && (
              <ErrorNote className="mt-4" onRetry={error.retry}>
                {error.message}
              </ErrorNote>
            )}

            {analysis && (
              <div className="mt-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 glass rounded-2xl px-4 py-3">
                  <div className="text-lg font-bold text-white">
                    {analysis.match.home}{' '}
                    <span className="mx-1 rounded bg-white/10 px-2">
                      {analysis.match.home_score ?? '-'}–{analysis.match.away_score ?? '-'}
                    </span>{' '}
                    {analysis.match.away}
                  </div>
                  <div className="text-xs text-slate-400">
                    {analysis.match.competition} · {analysis.match.date}
                  </div>
                </div>

                <div
                  className={`grid gap-4 lg:grid-cols-2 ${loadingAnalysis ? 'opacity-60 transition' : ''}`}
                >
                  <TeamPanel
                    team={analysis.home}
                    color={HOME_COLOR}
                    role={t('Local')}
                    score={analysis.match.home_score}
                  />
                  <TeamPanel
                    team={analysis.away}
                    color={AWAY_COLOR}
                    role={t('Visitante')}
                    score={analysis.match.away_score}
                  />
                </div>
              </div>
            )}

            {!analysis && !error && (
              <div className="mt-10 text-center text-sm text-slate-500">
                {t('Cargando datos del partido…')}
              </div>
            )}
          </>
        )}

        <footer className="mt-10 text-center text-xs text-slate-600">
          {t(
            'Temporada actual y modo entrenador: FotMob (partidos, tendencias, formaciones y métricas disponibles) · Análisis histórico: StatsBomb Open Data (eventos con posición, hasta 2023/24)',
          )}
        </footer>
      </div>
    </CollapseProvider>
  )
}
