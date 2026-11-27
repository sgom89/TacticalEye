import type {
  AiStatus,
  Analysis,
  Competition,
  FmCompetition,
  FmMatch,
  FmMatchDetail,
  FmMatchPlan,
  FmMatchPreparation,
  FmSquadOverview,
  FmTeamPatterns,
  FmTable,
  MatchSummary,
} from './types'

const BASE = '/api'

const LANG_KEY = 'te-lang'

/** Idioma activo: preferencia guardada o el del navegador (igual que el i18n de la UI). */
function currentLang(): 'es' | 'en' {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (stored === 'es' || stored === 'en') return stored
  } catch {
    /* sin almacenamiento disponible */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'es'
  return nav.toLowerCase().startsWith('es') ? 'es' : 'en'
}

/** Añade `lang` a una ruta del API para que el backend responda en el idioma activo. */
function withLang(path: string): string {
  const sep = path.includes('?') ? '&' : '?'
  return `${path}${sep}lang=${currentLang()}`
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + withLang(path))
  if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`)
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(BASE + withLang(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let detail = `API ${res.status}: ${res.statusText}`
    try {
      const data = (await res.json()) as { detail?: unknown }
      if (typeof data.detail === 'string') detail = data.detail
    } catch {
      // La respuesta no traía JSON; conservamos el mensaje genérico.
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

interface SseEvent {
  event: string
  data: unknown
}

/** Separa un bloque SSE («event:» + «data:») ya completo. */
function parseSse(block: string): SseEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
  }
  if (!data.length) return null
  try {
    return { event, data: JSON.parse(data.join('\n')) as unknown }
  } catch {
    return null
  }
}

export interface MatchPlanStreamHandlers {
  onMeta?: (info: { model: string; cached: boolean }) => void
  onDelta: (text: string) => void
  onDone?: (info: { elapsed_ms: number; model: string; cached: boolean }) => void
  signal?: AbortSignal
}

/** Genera el plan de partido por streaming y entrega el texto según va llegando. */
async function streamMatchPlan(
  body: { league: string; season: string; team_id: number; limit: number; force: boolean },
  handlers: MatchPlanStreamHandlers,
): Promise<void> {
  const res = await fetch(`${BASE}${withLang('/fotmob/match-plan/stream')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: handlers.signal,
  })
  if (!res.ok || !res.body) {
    let detail = `API ${res.status}: ${res.statusText}`
    try {
      const data = (await res.json()) as { detail?: unknown }
      if (typeof data.detail === 'string') detail = data.detail
    } catch {
      // La respuesta no traía JSON; conservamos el mensaje genérico.
    }
    throw new Error(detail)
  }

  const state: { failure: string | null; done: boolean } = { failure: null, done: false }
  const handle = (sse: SseEvent) => {
    const data = (sse.data ?? {}) as Record<string, unknown>
    if (sse.event === 'meta') {
      handlers.onMeta?.({ model: String(data.model ?? ''), cached: Boolean(data.cached) })
    } else if (sse.event === 'delta') {
      handlers.onDelta(String(data.text ?? ''))
    } else if (sse.event === 'done') {
      state.done = true
      handlers.onDone?.({
        elapsed_ms: Number(data.elapsed_ms ?? 0),
        model: String(data.model ?? ''),
        cached: Boolean(data.cached),
      })
    } else if (sse.event === 'error') {
      const fallback =
        currentLang() === 'en' ? 'The AI returned an error.' : 'La IA devolvió un error.'
      state.failure = String(data.detail ?? fallback)
    }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let sep = buffer.indexOf('\n\n')
      while (sep !== -1) {
        const sse = parseSse(buffer.slice(0, sep))
        buffer = buffer.slice(sep + 2)
        if (sse) handle(sse)
        sep = buffer.indexOf('\n\n')
      }
    }
  } catch (reason) {
    // El proxy de desarrollo puede cerrar la conexión justo después de «done»
    // (respuestas servidas desde caché llegan de golpe). Ese corte ya no importa.
    if (!state.done) throw reason
  }
  if (state.failure) throw new Error(state.failure)
}

export const api = {
  competitions: () => get<Competition[]>('/competitions'),
  teams: (competitionId: number, seasonId: number) =>
    get<string[]>(`/teams?competition_id=${competitionId}&season_id=${seasonId}`),
  matches: (competitionId: number, seasonId: number, team?: string) =>
    get<MatchSummary[]>(
      `/matches?competition_id=${competitionId}&season_id=${seasonId}` +
        (team ? `&team=${encodeURIComponent(team)}` : ''),
    ),
  analysis: (competitionId: number, seasonId: number, matchId: number) =>
    get<Analysis>(
      `/analysis?competition_id=${competitionId}&season_id=${seasonId}&match_id=${matchId}`,
    ),
  fotmobCompetitions: () => get<FmCompetition[]>('/fotmob/competitions'),
  fotmobTable: (league: string, season: string) =>
    get<FmTable>(
      `/fotmob/table?league=${encodeURIComponent(league)}&season=${encodeURIComponent(season)}`,
    ),
  fotmobMatches: (league: string, season: string, teamId?: number) =>
    get<FmMatch[]>(
      `/fotmob/matches?league=${encodeURIComponent(league)}&season=${encodeURIComponent(season)}` +
        (teamId ? `&team_id=${teamId}` : ''),
    ),
  fotmobMatch: (matchId: number) => get<FmMatchDetail>(`/fotmob/match?match_id=${matchId}`),
  fotmobTeamPatterns: (league: string, season: string, teamId: number, limit: number) =>
    get<FmTeamPatterns>(
      `/fotmob/team-patterns?league=${encodeURIComponent(league)}` +
        `&season=${encodeURIComponent(season)}&team_id=${teamId}&limit=${limit}`,
    ),
  fotmobMatchPreparation: (
    league: string,
    season: string,
    teamId: number,
    limit: number,
  ) =>
    get<FmMatchPreparation>(
      `/fotmob/match-preparation?league=${encodeURIComponent(league)}` +
        `&season=${encodeURIComponent(season)}&team_id=${teamId}&limit=${limit}`,
    ),
  fotmobSquadOverview: (league: string, season: string, teamId: number) =>
    get<FmSquadOverview>(
      `/fotmob/squad-overview?league=${encodeURIComponent(league)}` +
        `&season=${encodeURIComponent(season)}&team_id=${teamId}`,
    ),
  aiStatus: () => get<AiStatus>('/ai/status'),
  fotmobMatchPlan: (league: string, season: string, teamId: number, limit: number) =>
    post<FmMatchPlan>('/fotmob/match-plan', {
      league,
      season,
      team_id: teamId,
      limit,
    }),
  fotmobMatchPlanStream: (
    league: string,
    season: string,
    teamId: number,
    limit: number,
    handlers: MatchPlanStreamHandlers,
    force = false,
  ) => streamMatchPlan({ league, season, team_id: teamId, limit, force }, handlers),
}
