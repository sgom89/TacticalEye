import type {
  FmFormationUsage,
  FmPatternMatch,
  FmTeamPatterns as PatternReport,
  FmZone,
} from '../types'
import Collapsible from './Collapsible'
import Skeleton from './Skeleton'

function display(value: number | null, suffix = '', digits = 1) {
  return value == null ? '—' : `${value.toFixed(digits)}${suffix}`
}

function ZoneShare({ title, zone }: { title: string; zone: FmZone }) {
  const lanes: Array<[keyof FmZone, string]> = [
    ['left', 'Izquierdo'],
    ['center', 'Centro'],
    ['right', 'Derecho'],
  ]
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-4">
      <h4 className="mb-3 text-sm font-semibold text-white">{title}</h4>
      <div className="space-y-3">
        {lanes.map(([key, name]) => (
          <div key={key} className="grid grid-cols-[76px_minmax(0,1fr)_42px] items-center gap-2 text-xs">
            <span className="text-slate-400">{name}</span>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-300"
                style={{ width: `${Math.max(0, Math.min(100, zone[key]))}%` }}
              />
            </div>
            <span className="text-right font-semibold tabular-nums text-white">
              {zone[key].toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function InsightCard({
  title,
  text,
  confidence,
  kind,
}: {
  title: string
  text: string
  confidence: string
  kind: 'attack' | 'defense' | 'discipline'
}) {
  const isAttack = kind === 'attack'
  const tone = isAttack
    ? 'text-cyan-200'
    : kind === 'discipline'
      ? 'text-amber-200'
      : 'text-rose-200'
  return (
    <article className="surface min-w-0 rounded-xl border border-white/10 p-3">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h4 className={`text-sm font-semibold ${tone}`}>
          {title}
        </h4>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
          Confianza {confidence}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-slate-300">{text}</p>
    </article>
  )
}

function FormationCard({
  formations,
  coaches,
}: {
  formations: FmFormationUsage[]
  coaches: string[]
}) {
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-white">Estructuras observadas</h4>
          <p className="text-[11px] text-slate-500">Formación inicial reportada, no una inferencia del sistema</p>
        </div>
        {coaches.length > 0 && (
          <span className="text-right text-[10px] text-slate-500">
            {coaches.join(' · ')}
          </span>
        )}
      </div>
      {formations.length === 0 ? (
        <p className="text-xs text-slate-500">No hay formaciones disponibles en esta muestra.</p>
      ) : (
        <div className="space-y-3">
          {formations.map((item) => (
            <div key={item.formation} className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">{item.formation}</span>
                <span className="text-slate-400">{item.matches} partidos · {item.share.toFixed(0)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                  style={{ width: `${Math.max(0, Math.min(100, item.share))}%` }}
                />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-slate-500">
                <span>Goles {display(item.goals_for)}–{display(item.goals_against)}</span>
                <span>xG {display(item.xg_for, '', 2)}–{display(item.xg_against, '', 2)}</span>
                <span>{display(item.points_per_match)} pts/partido observados</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DisciplineCard({ data }: { data: PatternReport }) {
  const rows = [
    ['Faltas cometidas', data.metrics.fouls, 'por partido'],
    ['Tarjetas amarillas', data.metrics.yellow_cards, 'por partido'],
    ['Tarjetas rojas', data.metrics.red_cards, 'por partido'],
    ['Fueras de juego', data.metrics.offsides, 'por partido'],
    ['Córners', data.metrics.corners, 'por partido'],
    ['xG a balón parado', data.metrics.xg_set_play, 'por partido'],
  ]
  return (
    <div className="surface min-w-0 rounded-xl border border-amber-400/10 p-4">
      <div className="mb-3">
        <h4 className="text-sm font-semibold text-white">Disciplina y balón parado</h4>
        <p className="text-[11px] text-slate-500">Promedios por partido en la muestra seleccionada</p>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {rows.map(([title, value, unit]) => (
          <div key={title} className="min-w-0 border-l-2 border-amber-300/30 pl-2">
            <div className="truncate text-[10px] text-slate-500">{title}</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-white">{display(value as number | null, '', 2)}</div>
            <div className="text-[10px] text-slate-600">{unit}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function TrendChart({ matches }: { matches: FmPatternMatch[] }) {
  if (matches.length === 0) return null
  const width = 620
  const height = 210
  const padX = 34
  const padY = 20
  const values = matches.flatMap((m) => [m.xg_for ?? 0, m.xg_against ?? 0])
  const max = Math.max(2, ...values) * 1.15
  const x = (i: number) =>
    matches.length === 1
      ? width / 2
      : padX + (i / (matches.length - 1)) * (width - padX * 2)
  const y = (value: number) =>
    height - padY - (value / max) * (height - padY * 2)
  const pointsFor = matches.map((m, i) => `${x(i)},${y(m.xg_for ?? 0)}`).join(' ')
  const pointsAgainst = matches
    .map((m, i) => `${x(i)},${y(m.xg_against ?? 0)}`)
    .join(' ')

  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-white">Evolución de ocasiones (xG)</h4>
          <p className="text-[11px] text-slate-500">Partidos ordenados del más antiguo al más reciente</p>
        </div>
        <div className="flex gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-cyan-200">
            <i className="h-2 w-2 rounded-full bg-cyan-400" /> A favor
          </span>
          <span className="flex items-center gap-1.5 text-rose-200">
            <i className="h-2 w-2 rounded-full bg-rose-400" /> Concedido
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto min-w-[520px] w-full"
          role="img"
          aria-label="Evolución del xG a favor y concedido"
        >
          {[0, 1, 2, 3].map((tick) => {
            const value = (max * tick) / 3
            const yy = y(value)
            return (
              <g key={tick}>
                <line x1={padX} y1={yy} x2={width - padX} y2={yy} stroke="#263646" strokeWidth="1" />
                <text x="4" y={yy + 3} fill="#64748b" fontSize="9">{value.toFixed(1)}</text>
              </g>
            )
          })}
          <polyline points={pointsFor} fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinejoin="round" />
          <polyline points={pointsAgainst} fill="none" stroke="#fb7185" strokeWidth="2.5" strokeLinejoin="round" />
          {matches.map((match, i) => (
            <g key={match.match_id}>
              <title>
                {`${match.opponent} · ${match.date} · xG ${display(match.xg_for)} a favor / ${display(match.xg_against)} concedido`}
              </title>
              <circle cx={x(i)} cy={y(match.xg_for ?? 0)} r="3.5" fill="#22d3ee" stroke="#08121a" strokeWidth="1.5" />
              <circle cx={x(i)} cy={y(match.xg_against ?? 0)} r="3.5" fill="#fb7185" stroke="#08121a" strokeWidth="1.5" />
              <text x={x(i)} y={height - 3} textAnchor="middle" fill="#94a3b8" fontSize="8">
                {match.opponent.slice(0, 10)}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

function VenueCard({
  title,
  split,
}: {
  title: string
  split: PatternReport['venue_splits']['home']
}) {
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-white">{title}</h4>
        <span className="text-[11px] text-slate-500">{split.matches} partidos</span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <span className="text-slate-500">Goles a favor</span><b className="text-right text-white">{display(split.goals_for)}</b>
        <span className="text-slate-500">Goles concedidos</span><b className="text-right text-white">{display(split.goals_against)}</b>
        <span className="text-slate-500">Posesión</span><b className="text-right text-white">{display(split.possession, '%', 0)}</b>
        <span className="text-slate-500">xG a favor / contra</span>
        <b className="text-right text-white">{display(split.xg_for)} / {display(split.xg_against)}</b>
      </div>
    </div>
  )
}

export default function TeamPatterns({
  data,
  teamName,
  loading,
  limit,
  onLimitChange,
}: {
  data: PatternReport | null
  teamName: string | null
  loading: boolean
  limit: number
  onLimitChange: (limit: number) => void
}) {
  if (!data && !loading) return null

  const metrics = data?.metrics
  const cards = [
    ['Posesión media', display(metrics?.possession ?? null, '%', 0)],
    ['Precisión de pase', display(metrics?.pass_accuracy ?? null, '%', 0)],
    ['Tiros a favor / contra', `${display(metrics?.shots_for ?? null)} / ${display(metrics?.shots_against ?? null)}`],
    ['xG a favor / contra', `${display(metrics?.xg_for ?? null, '', 2)} / ${display(metrics?.xg_against ?? null, '', 2)}`],
    ['Centros precisos', display(metrics?.crosses ?? null)],
    ['Balones largos precisos', display(metrics?.long_balls ?? null)],
  ]

  return (
    <Collapsible
      title={data?.team.name ?? teamName ?? 'Analizando equipo…'}
      kicker="Data mining · Perfil táctico"
      tone="cyan"
      subtitle={
        data
          ? `${data.sample.analyzed} de ${data.sample.available} partidos analizados · temporada ${data.season}${
              data.sample.failed > 0 ? ` · ${data.sample.failed} partidos sin datos completos` : ''
            }`
          : undefined
      }
      actions={
        <label className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
          Muestra
          <select
            value={limit}
            onChange={(event) => onLimitChange(Number(event.target.value))}
            className="field rounded-lg border border-white/10 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400/60"
          >
            <option value={5}>Últimos 5</option>
            <option value={10}>Últimos 10</option>
            <option value={20}>Hasta 20</option>
          </select>
        </label>
      }
    >
      {loading ? (
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : data && data.sample.analyzed === 0 ? (
        <div className="surface rounded-xl border border-white/10 px-4 py-6 text-sm text-slate-400">
          Todavía no hay partidos finalizados con datos suficientes para analizar.
        </div>
      ) : data ? (
        <>
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {cards.map(([title, value]) => (
              <div key={title} className="surface min-w-0 rounded-xl border border-white/10 p-3">
                <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">{title}</div>
                <div className="mt-1 truncate text-lg font-bold tabular-nums text-white">{value}</div>
                <div className="text-[10px] text-slate-500">por partido</div>
              </div>
            ))}
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <ZoneShare title="Por dónde ataca el equipo" zone={data.attack_zones} />
            <ZoneShare title="Por dónde atacan sus rivales" zone={data.opponent_attack_zones} />
          </div>

          {data.insights.length > 0 && (
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {data.insights.map((insight, index) => (
                <InsightCard key={`${insight.kind}-${index}`} {...insight} />
              ))}
            </div>
          )}

          <div className="grid min-w-0 gap-3 xl:grid-cols-2">
            <FormationCard formations={data.formation_usage ?? []} coaches={data.coaches ?? []} />
            <DisciplineCard data={data} />
          </div>

          <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <TrendChart matches={data.matches} />
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <VenueCard title="En casa" split={data.venue_splits.home} />
              <VenueCard title="Fuera" split={data.venue_splits.away} />
            </div>
          </div>
          <p className="surface rounded-lg border border-white/5 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            {data.method_note}
          </p>
        </>
      ) : null}
    </Collapsible>
  )
}
