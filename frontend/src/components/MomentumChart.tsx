import type { FmMomentumPoint } from '../types'
import { useT } from '../i18n'

const HOME_COLOR = '#38bdf8'
const AWAY_COLOR = '#fb7185'

/** Momentum minuto a minuto. Positivo = local (arriba), negativo = visitante (abajo). */
export default function MomentumChart({
  data,
  homeName,
  awayName,
}: {
  data: FmMomentumPoint[]
  homeName: string
  awayName: string
}) {
  const t = useT()
  if (data.length === 0) return null

  const W = data.length
  const H = 100
  const mid = H / 2
  const maxAbs = Math.max(...data.map((d) => Math.abs(d.value)), 1)
  const maxMinute = data[data.length - 1]?.minute ?? W
  const ticks = [0, 15, 30, 45, 60, 75, 90].filter((t) => t <= maxMinute)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2 text-xs">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: HOME_COLOR }}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HOME_COLOR }} />
            {homeName}
          </span>
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: AWAY_COLOR }}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: AWAY_COLOR }} />
            {awayName}
          </span>
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full">
        <line
          x1={0}
          y1={mid}
          x2={W}
          y2={mid}
          stroke="#475569"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        {data.map((d, i) => {
          const h = (Math.abs(d.value) / maxAbs) * (mid - 4)
          const home = d.value >= 0
          return (
            <rect
              key={i}
              x={i}
              y={home ? mid - h : mid}
              width={1}
              height={h}
              fill={home ? HOME_COLOR : AWAY_COLOR}
              opacity={0.8}
            />
          )
        })}
      </svg>

      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
        {ticks.map((tick) => (
          <span key={tick}>{tick}′</span>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        {t('Quién domina en cada tramo del partido según la presión y las ocasiones.')}
      </p>
    </div>
  )
}
