import type { PlayerPos } from '../types'
import { useT } from '../i18n'

interface PitchSVGProps {
  positions: PlayerPos[]
  color: string
}

const W = 120
const H = 80
const PAD = 8

/** Campo de fútbol en SVG (coordenadas StatsBomb 120x80) con la posición media de cada jugador. */
export default function PitchSVG({ positions, color }: PitchSVGProps) {
  const t = useT()
  return (
    <svg
      viewBox={`${-PAD} ${-PAD} ${W + PAD * 2} ${H + PAD * 2}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={t('Mapa de posiciones medias')}
    >
      <defs>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#12532f" />
          <stop offset="100%" stopColor="#0a3620" />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={W} height={H} rx={1} fill="url(#grass)" />

      {/* franjas de césped */}
      {Array.from({ length: 10 }).map((_, i) => (
        <rect key={i} x={i * 12} y={0} width={6} height={H} fill="#ffffff" opacity={0.03} />
      ))}

      {/* líneas del campo */}
      <g stroke="#dff3e7" strokeWidth={0.45} fill="none" opacity={0.8}>
        <rect x={0} y={0} width={W} height={H} />
        <line x1={W / 2} y1={0} x2={W / 2} y2={H} />
        <circle cx={W / 2} cy={H / 2} r={9.15} />
        <circle cx={12} cy={40} r={0.7} fill="#dff3e7" />
        <circle cx={W - 12} cy={40} r={0.7} fill="#dff3e7" />
        <rect x={0} y={18} width={18} height={44} />
        <rect x={W - 18} y={18} width={18} height={44} />
        <rect x={0} y={30} width={6} height={20} />
        <rect x={W - 6} y={30} width={6} height={20} />
      </g>

      {/* porterías */}
      <g fill="#dff3e7" opacity={0.9}>
        <rect x={-2} y={36} width={2} height={8} />
        <rect x={W} y={36} width={2} height={8} />
      </g>

      {/* jugadores */}
      {positions.map((p) => (
        <g key={p.player}>
          <circle cx={p.x} cy={p.y} r={2.6} fill={color} stroke="#08121a" strokeWidth={0.5} />
          <text
            x={p.x}
            y={p.y - 3.6}
            textAnchor="middle"
            fontSize={3.1}
            fontWeight={700}
            fill="#f1f5f9"
          >
            {p.short}
          </text>
        </g>
      ))}
    </svg>
  )
}
