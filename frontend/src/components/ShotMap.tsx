import type { FmMatchDetail, FmShot } from '../types'
import { useT } from '../i18n'

// Media campo (mitad de ataque). Coordenadas base tipo StatsBomb (60 x 80) con
// la portería a la derecha; se escalan las de FotMob (0-100) a este sistema.
const W = 60
const H = 80
const PAD = 6

const HOME_COLOR = '#38bdf8'
const AWAY_COLOR = '#fb7185'

function shotFill(s: FmShot) {
  if (s.event === 'Goal') return '#34d399'
  if (s.on_target) return '#38bdf8'
  if (s.blocked) return '#94a3b8'
  return '#64748b'
}

function HalfPitch({
  name,
  goals,
  xg,
  color,
  shots,
}: {
  name: string
  goals: number
  xg: number
  color: string
  shots: FmShot[]
}) {
  const t = useT()
  // Los goles se dibujan al final para que queden por encima del resto.
  const ordered = [...shots].sort((a, b) => Number(a.event === 'Goal') - Number(b.event === 'Goal'))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-semibold text-white">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
          {name}
        </span>
        <span className="text-slate-300">
          {goals} <span className="text-slate-500">{t('goles')}</span> · {xg.toFixed(2)}{' '}
          <span className="text-slate-500">xG</span>
        </span>
      </div>

      <svg
        viewBox={`${-PAD} ${-PAD} ${W + PAD * 2} ${H + PAD * 2}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={t('Mapa de tiros de {name}', { name })}
      >
        <defs>
          <linearGradient id={`grass-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#12532f" />
            <stop offset="100%" stopColor="#0a3620" />
          </linearGradient>
        </defs>

        <rect x={0} y={0} width={W} height={H} fill={`url(#grass-${color.replace('#', '')})`} />
        {Array.from({ length: 5 }).map((_, i) => (
          <rect key={i} x={i * 12} y={0} width={6} height={H} fill="#ffffff" opacity={0.03} />
        ))}

        {/* líneas del campo (mitad derecha: arco de medio campo + área) */}
        <g stroke="#dff3e7" strokeWidth={0.45} fill="none" opacity={0.8}>
          <rect x={0} y={0} width={W} height={H} />
          <path d="M 0 30.85 A 9.15 9.15 0 0 1 0 49.15" />
          <rect x={42} y={18} width={18} height={44} />
          <rect x={54} y={30} width={6} height={20} />
          <path d="M 42 45.89 A 9.15 9.15 0 0 1 42 34.11" />
          <circle cx={49} cy={40} r={0.7} fill="#dff3e7" />
        </g>

        <g fill="#dff3e7" opacity={0.9}>
          <rect x={W} y={36} width={2} height={8} />
        </g>

        {ordered.map((s, i) => {
          const cx = (s.x / 100) * W
          const cy = (s.y / 100) * H
          const r = 0.8 + Math.sqrt(Math.max(s.xg, 0)) * 3.2
          const fill = shotFill(s)
          return (
            <g key={i}>
              <title>
                {`${s.player} · ${s.minute}' · ${s.xg.toFixed(2)} xG (${s.situation})`}
              </title>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                fillOpacity={s.event === 'Goal' ? 0.95 : 0.7}
                stroke={s.event === 'Goal' ? '#ffffff' : '#08121a'}
                strokeWidth={s.event === 'Goal' ? 0.5 : 0.3}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Leyenda de colores del mapa de tiros (se coloca en la cabecera del desplegable). */
export function ShotMapLegend() {
  const t = useT()
  const items: Array<[string, string]> = [
    ['#34d399', t('Gol')],
    ['#38bdf8', t('A puerta')],
    ['#94a3b8', t('Bloqueado')],
    ['#64748b', t('Fuera', undefined, 'shot')],
  ]
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
      {items.map(([c, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c }} />
          {label}
        </span>
      ))}
    </div>
  )
}

/** Mapa de tiros con xG por equipo (datos de FotMob). El tamaño del punto crece con el xG. */
export default function ShotMap({ data }: { data: FmMatchDetail }) {
  const t = useT()
  const home = data.shots.filter((s) => s.team === 'home')
  const away = data.shots.filter((s) => s.team === 'away')

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <HalfPitch
          name={data.home.name}
          goals={data.home.goals}
          xg={data.home.xg}
          color={HOME_COLOR}
          shots={home}
        />
        <HalfPitch
          name={data.away.name}
          goals={data.away.goals}
          xg={data.away.xg}
          color={AWAY_COLOR}
          shots={away}
        />
      </div>
      {data.shots.length === 0 && (
        <p className="mt-2 text-center text-sm text-slate-500">
          {t('Sin datos de tiros para este partido.')}
        </p>
      )}
    </>
  )
}
