import { useState } from 'react'
import { useI18n, useT } from '../i18n'
import type { FmMatchDetail, FmPlayer } from '../types'
import Collapsible from './Collapsible'
import Formation from './Formation'
import HeatMap from './HeatMap'
import MomentumChart from './MomentumChart'

// Traducción de las etiquetas de estadística que envía FotMob (en inglés).
const LABELS: Record<string, string> = {
  Touches: 'Toques',
  'Touches in opposition box': 'Toques en área rival',
  'Passes into final third': 'Pases al último tercio',
  'Line breaking passes': 'Pases que rompen líneas',
  'Accurate long balls': 'Balones largos',
  Dispossessed: 'Posesiones perdidas',
  'Defensive actions': 'Acciones defensivas',
  Tackles: 'Entradas',
  Blocks: 'Bloqueos',
  Clearances: 'Despejes',
  'Headed clearance': 'Despejes de cabeza',
  Interceptions: 'Intercepciones',
  Recoveries: 'Recuperaciones',
  'Dribbled past': 'Regates superados',
  'Ground duels won': 'Duelos terrestres ganados',
  'Aerial duels won': 'Duelos aéreos ganados',
  'Was fouled': 'Faltas recibidas',
  'Fouls committed': 'Faltas cometidas',
  'Duels won': 'Duelos ganados',
  'Duels lost': 'Duelos perdidos',
}

const RADAR_METRICS = [
  { key: 'rating', label: 'Valoración' },
  { key: 'passing', label: 'Pases' },
  { key: 'creation', label: 'Creación' },
  { key: 'duels', label: 'Duelos' },
  { key: 'defense', label: 'Defensa' },
] as const

function label(text: string, lang: 'es' | 'en') {
  return lang === 'es' ? (LABELS[text] ?? text) : text
}

function radarValues(player: FmPlayer, team: FmPlayer[]) {
  const maxOf = (get: (p: FmPlayer) => number) =>
    Math.max(...team.map(get), 1)
  // El backend traduce el grupo según el idioma («Duelos» en es, «Duels» en en).
  const duels =
    player.details.find((group) => group.group === 'Duelos' || group.group === 'Duels')
      ?.items ?? []
  const won = duels.find((item) => item.label === 'Duels won')?.value ?? 0
  const lost = duels.find((item) => item.label === 'Duels lost')?.value ?? 0

  return [
    Math.max(0, Math.min(100, (player.rating ?? 0) * 10)),
    player.pass_pct ?? 0,
    ((player.chances_created ?? 0) /
      maxOf((p) => p.chances_created ?? 0)) *
      100,
    won + lost > 0 ? (won / (won + lost)) * 100 : 0,
    ((player.defensive_actions ?? 0) /
      maxOf((p) => p.defensive_actions ?? 0)) *
      100,
  ]
}

function RadarChart({ player, team }: { player: FmPlayer; team: FmPlayer[] }) {
  const t = useT()
  const center = 110
  const radius = 68
  const angle = (index: number) => (-Math.PI / 2) + (index * Math.PI * 2) / RADAR_METRICS.length
  const point = (index: number, value: number, scale = radius) => {
    const r = scale * Math.max(0, Math.min(100, value)) / 100
    return [center + Math.cos(angle(index)) * r, center + Math.sin(angle(index)) * r]
  }
  const values = radarValues(player, team)
  const teamValues = RADAR_METRICS.map((_, i) => {
    const scores = team.map((p) => radarValues(p, team)[i])
    return scores.reduce((sum, score) => sum + score, 0) / Math.max(scores.length, 1)
  })
  const polygon = (scores: number[]) =>
    scores.map((score, i) => point(i, score).join(',')).join(' ')

  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-3">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-white">{t('Perfil de rendimiento')}</span>
        <span className="flex gap-3 text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-cyan-400" />{t('Jugador')}</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-slate-400" />{t('Media equipo')}</span>
        </span>
      </div>
      <svg viewBox="0 0 220 220" className="mx-auto block w-full max-w-[320px]" role="img" aria-label={t('Radar de rendimiento de {name}', { name: player.name })}>
        {[20, 40, 60, 80, 100].map((level) => (
          <polygon
            key={level}
            points={RADAR_METRICS.map((_, i) => point(i, level).join(',')).join(' ')}
            fill="none"
            stroke="#334155"
            strokeWidth="0.8"
          />
        ))}
        {RADAR_METRICS.map((metric, i) => {
          const [x, y] = point(i, 100)
          const [lx, ly] = point(i, 118)
          return (
            <g key={metric.key}>
              <line x1={center} y1={center} x2={x} y2={y} stroke="#334155" strokeWidth="0.8" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="#94a3b8" fontSize="8">
                {t(metric.label)}
              </text>
            </g>
          )
        })}
        <polygon points={polygon(teamValues)} fill="#94a3b8" fillOpacity="0.12" stroke="#94a3b8" strokeOpacity="0.75" strokeWidth="1.3" />
        <polygon points={polygon(values)} fill="#22d3ee" fillOpacity="0.22" stroke="#22d3ee" strokeWidth="2" />
        {values.map((value, i) => {
          const [x, y] = point(i, value)
          return <circle key={RADAR_METRICS[i].key} cx={x} cy={y} r="2.4" fill="#67e8f9" />
        })}
      </svg>
      <div className="space-y-2">
        {RADAR_METRICS.map((metric, i) => (
          <div key={metric.key} className="grid grid-cols-[68px_minmax(0,1fr)_34px] items-center gap-2 text-[10px]">
            <span className="truncate text-slate-400">{t(metric.label)}</span>
            <div className="relative h-1.5 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-cyan-400" style={{ width: `${values[i]}%` }} />
              <span className="absolute -top-0.5 h-2.5 w-px bg-slate-200" style={{ left: `${teamValues[i]}%` }} title={t('Media equipo')} />
            </div>
            <span className="text-right font-semibold text-white">{Math.round(values[i])}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function PlayerDetail({ players }: { players: FmPlayer[] }) {
  const { lang } = useI18n()
  const [pid, setPid] = useState<number | null>(players[0]?.id ?? null)
  const player = players.find((p) => p.id === pid) ?? players[0]
  if (!player) return null
  const teammates = players.filter((p) => p.team_id === player.team_id)

  return (
    <div className="min-w-0">
      <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-lg font-bold text-white">{player.name}</div>
          <div className="text-xs text-slate-400">{player.team} · {player.minutes ?? '—'} min</div>
        </div>
        <select
          value={player.id}
          onChange={(e) => setPid(Number(e.target.value))}
          className="field max-w-full rounded-lg border border-white/10 px-2 py-2 text-xs text-slate-100 outline-none focus:border-emerald-400/60 sm:max-w-[260px]"
        >
          {players.map((p) => (
            <option key={p.id} value={p.id}>{p.team} · {p.name}</option>
          ))}
        </select>
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <RadarChart player={player} team={teammates} />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {player.details.map((g) => (
            <div key={g.group} className="surface min-w-0 rounded-xl border border-white/10 p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.group}</div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {g.items.map((it) => (
                  <div key={it.label} className="flex min-w-0 items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-slate-400">{label(it.label, lang)}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-white">
                      {it.total != null ? `${it.value ?? 0}/${it.total}` : (it.value ?? '–')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Conjunto de vistas que un entrenador necesita para analizar un partido. */
export default function CoachView({ data }: { data: FmMatchDetail }) {
  const t = useT()
  return (
    <div className="min-w-0 space-y-3">
      <div className="glass rounded-2xl border border-emerald-400/20 px-4 py-2 text-xs text-emerald-200">
        {t('Vista del entrenador: alineaciones, mapas de calor por jugador, momentum y detalle individual.')}
      </div>

      {data.lineups && (
        <Collapsible title={t('Alineaciones y formación')} kicker={t('Once inicial')} tone="emerald">
          <Formation
            home={data.lineups.home}
            away={data.lineups.away}
            homeName={data.home.name}
            awayName={data.away.name}
          />
        </Collapsible>
      )}

      <Collapsible title={t('Mapa de calor por jugador')} kicker={t('Movilidad')} tone="cyan">
        <HeatMap players={data.players} home={data.home} away={data.away} />
      </Collapsible>

      {data.momentum.length > 0 && (
        <Collapsible title={t('Momentum del partido')} kicker={t('Dominio')} tone="violet">
          <MomentumChart
            data={data.momentum}
            homeName={data.home.name}
            awayName={data.away.name}
          />
        </Collapsible>
      )}

      <Collapsible title={t('Informe individual')} kicker={t('Jugador a jugador')} tone="violet">
        <PlayerDetail players={data.players} />
      </Collapsible>
    </div>
  )
}
