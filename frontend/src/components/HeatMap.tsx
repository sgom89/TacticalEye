import { useState } from 'react'
import type { FmPlayer } from '../types'
import { useT } from '../i18n'
import FullPitchLines, { FIELD_H, FIELD_W } from './FullPitch'

const GRID_X = 42
const GRID_Y = 27
const SIGMA = 5.2

function heatColor(value: number) {
  const stops = [
    { at: 0.08, color: [37, 99, 235] },
    { at: 0.32, color: [34, 211, 238] },
    { at: 0.56, color: [74, 222, 128] },
    { at: 0.78, color: [250, 204, 21] },
    { at: 1, color: [248, 67, 54] },
  ]
  const scaled = Math.max(0, Math.min(1, (value - 0.04) / 0.96))
  const next = stops.findIndex((stop) => scaled <= stop.at)
  const right = stops[Math.max(0, next)]
  const left = stops[Math.max(0, next - 1)]
  const amount = right.at === left.at ? 0 : (scaled - left.at) / (right.at - left.at)
  const rgb = left.color.map((channel, i) =>
    Math.round(channel + (right.color[i] - channel) * amount),
  )
  return `rgb(${rgb.join(' ')})`
}

function buildHeatCells(points: ReadonlyArray<readonly [number, number]>) {
  if (!points.length) return []
  const sigma2 = 2 * SIGMA * SIGMA
  const raw = Array.from({ length: GRID_X * GRID_Y }, (_, index) => {
    const x = ((index % GRID_X) + 0.5) * (100 / GRID_X)
    const y = (Math.floor(index / GRID_X) + 0.5) * (100 / GRID_Y)
    return points.reduce((sum, [px, py]) => {
      const dx = x - px
      const dy = (y - py) * (FIELD_W / FIELD_H)
      return sum + Math.exp(-(dx * dx + dy * dy) / sigma2)
    }, 0)
  })
  const peak = Math.max(...raw, 1)
  return raw.map((density, index) => ({
    x: (index % GRID_X) * (FIELD_W / GRID_X),
    y: Math.floor(index / GRID_X) * (FIELD_H / GRID_Y),
    intensity: density / peak,
  }))
}

/** Mapa de calor de un jugador a lo largo de todo el campo (datos de FotMob). */
export default function HeatMap({
  players,
  home,
  away,
}: {
  players: FmPlayer[]
  home: { id: number; name: string }
  away: { id: number; name: string }
}) {
  const withHeat = players.filter((p) => p.heatmap.length > 0)
  const t = useT()
  const [team, setTeam] = useState<'home' | 'away'>('home')
  const [pid, setPid] = useState<number | null>(null)

  const teamId = team === 'home' ? home.id : away.id
  const roster = withHeat.filter((p) => p.team_id === teamId)
  const player = roster.find((p) => p.id === pid) ?? roster[0]

  // FotMob da los mapas relativos a la dirección de ataque; el visitante se espeja.
  // FotMob da los mapas relativos a la dirección de ataque; el visitante se espeja.
  const points = (player?.heatmap ?? []).map(([x, y]) => [
    team === 'home' ? x : 100 - x,
    y,
  ] as const)
  const cells = buildHeatCells(points)

  if (withHeat.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {t('FotMob no ofrece mapas de calor para este partido.')}
      </p>
    )
  }

  return (
    <div className="min-w-0">
      <div className="mb-3 inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 text-xs">
        {(['home', 'away'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTeam(t)}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              team === t ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t === 'home' ? home.name : away.name}
          </button>
        ))}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-2">
          {player && (
            <div className="surface rounded-xl border border-white/10 px-3 py-2">
              <div className="text-sm font-bold text-white">
                {player.shirt && <span className="mr-1 text-slate-500">{player.shirt}</span>}
                {player.name}
              </div>
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-400">
                {player.rating != null && (
                  <span>{t('Nota')} {player.rating.toFixed(1)}</span>
                )}
                {player.minutes != null && <span>{player.minutes}′</span>}
              </div>
            </div>
          )}
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {roster.map((p) => (
              <button
                key={p.id}
                onClick={() => setPid(p.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                  player?.id === p.id
                    ? 'bg-white/10 text-white'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <span className="w-5 shrink-0 text-center text-[10px] text-slate-500">
                  {p.shirt ?? ''}
                </span>
                <span className="truncate font-medium">{p.name}</span>
                {p.rating != null && (
                  <span className="ml-auto shrink-0 font-semibold text-emerald-300">
                    {p.rating.toFixed(1)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div>
          <svg viewBox={`0 0 ${FIELD_W} ${FIELD_H}`} className="h-auto w-full select-none">
            <defs>
              <linearGradient id="heat-grass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f3f26" />
                <stop offset="100%" stopColor="#082315" />
              </linearGradient>
              <filter id="heat-smooth" x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="1.1" />
              </filter>
            </defs>
            <rect x={0} y={0} width={FIELD_W} height={FIELD_H} fill="url(#heat-grass)" />
            {Array.from({ length: 10 }).map((_, i) => (
              <rect key={i} x={i * 10.5} y={0} width={5.25} height={FIELD_H} fill="#ffffff" opacity={0.025} />
            ))}
            <g filter="url(#heat-smooth)">
              {cells.map((cell, i) =>
                cell.intensity > 0.035 ? (
                  <rect
                    key={i}
                    x={cell.x}
                    y={cell.y}
                    width={FIELD_W / GRID_X + 0.08}
                    height={FIELD_H / GRID_Y + 0.08}
                    fill={heatColor(cell.intensity)}
                    opacity={Math.min(0.92, cell.intensity * 1.35)}
                  />
                ) : null,
              )}
            </g>
            <g>
              {points.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={(x / 100) * FIELD_W}
                  cy={(y / 100) * FIELD_H}
                  r={0.38}
                  fill="#fff"
                  opacity={0.2}
                />
              ))}
            </g>
            <FullPitchLines />
          </svg>
          <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span>{t('Baja intensidad')}</span>
            <span className="h-2 flex-1 rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 via-green-400 via-yellow-300 to-red-500" />
            <span>{t('Alta')}</span>
            <span className="text-slate-500">{player?.heatmap.length ?? 0} {t('muestras')}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
