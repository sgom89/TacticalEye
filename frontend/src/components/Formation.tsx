import type { FmLineupSide } from '../types'
import { useT } from '../i18n'
import FullPitchLines, { FIELD_H, FIELD_W } from './FullPitch'

const HOME_COLOR = '#38bdf8'
const AWAY_COLOR = '#fb7185'

function ratingColor(rating: number | null) {
  if (rating == null) return '#94a3b8'
  if (rating >= 7.5) return '#34d399'
  if (rating >= 6.5) return '#38bdf8'
  if (rating >= 5.5) return '#fbbf24'
  return '#fb7185'
}

function TeamDots({
  side,
  home,
  color,
}: {
  side: FmLineupSide
  home: boolean
  color: string
}) {
  return (
    <>
      {side.starters.map((p) => {
        const lx = p.x ?? 0.5
        const ly = p.y ?? 0.5
        // El local ataca hacia la derecha; el visitante se espeja.
        const x = home ? lx * (FIELD_W / 2) : FIELD_W - lx * (FIELD_W / 2)
        const y = ly * FIELD_H
        return (
          <g key={p.id}>
            <title>{`${p.name}${p.rating != null ? ` · ${p.rating.toFixed(1)}` : ''}`}</title>
            <circle cx={x} cy={y} r={4} fill={ratingColor(p.rating)} stroke={color} strokeWidth={0.6} />
            <text
              x={x}
              y={y + 1.35}
              textAnchor="middle"
              fontSize={3.6}
              fontWeight={700}
              fill="#08121a"
            >
              {p.shirt ?? ''}
            </text>
          </g>
        )
      })}
    </>
  )
}

/** Alineaciones de ambos equipos sobre el campo (formación y valoración por jugador). */
export default function Formation({
  home,
  away,
  homeName,
  awayName,
}: {
  home: FmLineupSide
  away: FmLineupSide
  homeName: string
  awayName: string
}) {
  const t = useT()
  return (
    <>
      <div className="mb-2 grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="font-semibold text-white">{homeName}</span>{' '}
          <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-semibold text-sky-300">
            {home.formation ?? '—'}
          </span>
          {home.coach && <div className="text-slate-500">{t('Entrenador:')} {home.coach}</div>}
        </div>
        <div className="text-right">
          <span className="rounded bg-rose-400/15 px-1.5 py-0.5 font-semibold text-rose-300">
            {away.formation ?? '—'}
          </span>{' '}
          <span className="font-semibold text-white">{awayName}</span>
          {away.coach && <div className="text-slate-500">{t('Entrenador:')} {away.coach}</div>}
        </div>
      </div>

      <svg viewBox={`0 0 ${FIELD_W} ${FIELD_H}`} className="h-auto w-full select-none">
        <defs>
          <linearGradient id="form-grass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#12532f" />
            <stop offset="100%" stopColor="#0a3620" />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={FIELD_W} height={FIELD_H} fill="url(#form-grass)" />
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={i} x={i * 10.5} y={0} width={5.25} height={FIELD_H} fill="#ffffff" opacity={0.03} />
        ))}
        <FullPitchLines />
        <TeamDots side={home} home color={HOME_COLOR} />
        <TeamDots side={away} home={false} color={AWAY_COLOR} />
      </svg>

      <p className="mt-2 text-[11px] text-slate-500">
        {t('Pasa el cursor sobre un jugador para ver su nombre y valoración. Color según nota.')}
      </p>
    </>
  )
}
