import type { TeamInsights } from '../types'
import { useT } from '../i18n'
import PitchSVG from './PitchSVG'

interface TeamPanelProps {
  team: TeamInsights
  color: string
  role: string
  score: number | null
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="surface rounded-xl px-3 py-2 text-center ring-1 ring-white/10">
      <div className="text-lg font-bold text-white">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
    </div>
  )
}

function ChannelBar({ channel, value, color }: { channel: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-16 shrink-0 text-slate-400">{channel}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${value * 100}%`, backgroundColor: color }} />
      </div>
      <span className="w-10 shrink-0 text-right font-medium text-slate-300">
        {Math.round(value * 100)}%
      </span>
    </div>
  )
}

/** Panel de un equipo: cabecera, KPIs, reparto por carriles y mapa de posiciones. */
export default function TeamPanel({ team, color, role, score }: TeamPanelProps) {
  const t = useT()
  const { channel_share: ch } = team
  return (
    <section className="glass rounded-2xl p-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
          <h3 className="text-lg font-bold text-white">{team.team}</h3>
          {score !== null && (
            <span className="rounded-md bg-white/10 px-2 py-0.5 text-sm font-semibold text-white">
              {score}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wide text-slate-400">{role}</span>
          {team.formation && (
            <span
              className="rounded-md px-2 py-0.5 text-sm font-bold"
              style={{ backgroundColor: `${color}22`, color }}
            >
              {team.formation}
            </span>
          )}
        </div>
      </header>

      <div className="mb-3 grid grid-cols-3 gap-2">
        <Kpi label={t('Tiros')} value={team.shots} />
        <Kpi label={t('Goles')} value={team.goals} />
        <Kpi label="xG" value={team.xg.toFixed(2)} />
      </div>

      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {t('Último tercio por carril')}
      </div>
      <div className="mb-3 space-y-1.5">
        <ChannelBar channel={t('Izquierda')} value={ch.left} color={color} />
        <ChannelBar channel={t('Centro')} value={ch.center} color={color} />
        <ChannelBar channel={t('Derecha')} value={ch.right} color={color} />
      </div>

      <PitchSVG positions={team.average_positions} color={color} />
    </section>
  )
}
