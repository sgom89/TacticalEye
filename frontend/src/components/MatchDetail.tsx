import type { FmMatchDetail, FmPlayer, FmStat, FmZone } from '../types'
import { useT } from '../i18n'
import CoachView from './CoachView'
import Collapsible from './Collapsible'
import ShotMap, { ShotMapLegend } from './ShotMap'

const HOME_COLOR = '#38bdf8'
const AWAY_COLOR = '#fb7185'

function fmtDateTime(iso: string | null) {
  if (!iso) return null
  const [date, time] = iso.split('T')
  const [y, m, d] = date.split('-')
  const hhmm = time ? time.slice(0, 5) : ''
  return `${d}/${m}/${y}${hhmm ? ` · ${hhmm}` : ''}`
}

/** Busca una estadística por su título (texto parcial, sin distinguir mayúsculas). */
function findStat(stats: FmStat[], needle: string): FmStat | undefined {
  const n = needle.toLowerCase()
  return stats.find((s) => s.title.toLowerCase().includes(n))
}

function StatRow({ stat }: { stat: FmStat }) {
  const total = stat.home + stat.away
  const homePct = total > 0 ? (stat.home / total) * 100 : 50
  return (
    <div className="min-w-0 py-1.5">
      <div className="mb-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-2 text-xs">
        <span className="truncate font-semibold text-white">{stat.home_text}</span>
        <span className="truncate text-center text-slate-400">{stat.title}</span>
        <span className="truncate text-right font-semibold text-white">{stat.away_text}</span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-white/10">
        <div style={{ width: `${homePct}%`, backgroundColor: HOME_COLOR }} />
        <div style={{ width: `${100 - homePct}%`, backgroundColor: AWAY_COLOR }} />
      </div>
    </div>
  )
}

function KeyStat({ stat }: { stat: FmStat }) {
  return (
    <div className="surface rounded-xl border border-white/10 px-3 py-2 text-center">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{stat.title}</div>
      <div className="mt-1 flex items-center justify-center gap-2 text-lg font-bold text-white">
        <span style={{ color: HOME_COLOR }}>{stat.home_text}</span>
        <span className="text-slate-600">–</span>
        <span style={{ color: AWAY_COLOR }}>{stat.away_text}</span>
      </div>
    </div>
  )
}

function ZoneBar({ label, zone, color }: { label: string; zone: FmZone; color: string }) {
  const t = useT()
  const total = zone.left + zone.center + zone.right || 1
  const parts: Array<[string, number]> = [
    [t('Izq'), (zone.left / total) * 100],
    [t('Cen'), (zone.center / total) * 100],
    [t('Der'), (zone.right / total) * 100],
  ]
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-white">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        {label}
      </div>
      <div className="flex h-4 overflow-hidden rounded-md">
        {parts.map(([name, pct]) => (
          <div
            key={name}
            className="flex items-center justify-center text-[10px] font-semibold text-slate-900"
            style={{ width: `${pct}%`, backgroundColor: color, opacity: 0.35 + (pct / 100) * 0.6 }}
            title={`${name}: ${pct.toFixed(0)}%`}
          >
            {pct >= 12 ? `${pct.toFixed(0)}%` : ''}
          </div>
        ))}
      </div>
    </div>
  )
}

function PlayerTable({ title, color, players }: { title: string; color: string; players: FmPlayer[] }) {
  const t = useT()
  return (
    <div className="surface min-w-0 rounded-2xl border border-white/10 p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
        <h4 className="text-sm font-bold text-white">{title}</h4>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-slate-400">
              <th className="py-1.5 pr-2">{t('Jugador')}</th>
              <th className="py-1.5 pr-2 text-center">{t('Nota')}</th>
              <th className="py-1.5 pr-2 text-center">{t('Min')}</th>
              <th className="py-1.5 pr-2 text-center">{t('G', undefined, 'player')}</th>
              <th className="py-1.5 pr-2 text-center">{t('A')}</th>
              <th className="py-1.5 pr-2 text-center">{t('Pases')}</th>
              <th className="py-1.5 text-center">{t('% Pases')}</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.id} className="border-t border-white/5">
                <td className="py-1.5 pr-2 font-medium text-white">
                  {p.shirt ? <span className="mr-1 text-slate-500">{p.shirt}</span> : null}
                  {p.name}
                  {p.is_gk ? <span className="ml-1 text-[10px] text-amber-300">{t('POR')}</span> : null}
                </td>
                <td className="py-1.5 pr-2 text-center font-bold text-emerald-300">
                  {p.rating != null ? p.rating.toFixed(1) : '–'}
                </td>
                <td className="py-1.5 pr-2 text-center text-slate-300">{p.minutes ?? '–'}</td>
                <td className="py-1.5 pr-2 text-center text-slate-300">{p.goals ?? 0}</td>
                <td className="py-1.5 pr-2 text-center text-slate-300">{p.assists ?? 0}</td>
                <td className="py-1.5 pr-2 text-center text-slate-300">
                  {p.passes != null && p.passes_total != null
                    ? `${p.passes}/${p.passes_total}`
                    : (p.passes ?? '–')}
                </td>
                <td className="py-1.5 text-center text-slate-300">
                  {p.pass_pct != null ? `${p.pass_pct}%` : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Ficha completa de un partido: highlights, estadísticas, jugadores, zonas y mapa de tiros. */
export default function MatchDetail({ data }: { data: FmMatchDetail }) {
  const t = useT()
  const { home, away, info } = data
  const stats = data.team_stats
  const keyTitles = ['Ball possession', 'Total shots', 'Shots on target', 'Expected goals', 'Accurate passes']
  const keyStats = keyTitles
    .map((title) => findStat(stats, title))
    .filter((s): s is FmStat => Boolean(s))

  const statsGroupLabel = t('Estadísticas')
  const restGroups = Array.from(new Set(stats.map((s) => s.group ?? statsGroupLabel)))
  const homePlayers = data.players.filter((p) => p.team_id === home.id)
  const awayPlayers = data.players.filter((p) => p.team_id === away.id)

  return (
    <div className="min-w-0 space-y-3">
      {/* Marcador y contexto: siempre visible, es el encabezado del partido. */}
      <div className="glass rounded-2xl p-4">
        <div className="mb-3 text-center text-[11px] uppercase tracking-wide text-slate-400">
          {[data.league, data.round].filter(Boolean).join(' · ')}
        </div>
        <div className="grid min-w-0 grid-cols-3 items-center gap-2">
          <div className="min-w-0 truncate text-right text-base font-bold text-white sm:text-lg">{home.name}</div>
          <div className="text-center text-3xl font-extrabold text-white">
            {home.goals} <span className="text-slate-600">–</span> {away.goals}
          </div>
          <div className="min-w-0 truncate text-left text-base font-bold text-white sm:text-lg">{away.name}</div>
        </div>
        <div className="mt-2 grid grid-cols-3 items-center gap-2 text-xs text-slate-400">
          <div className="text-right">{home.xg.toFixed(2)} xG</div>
          <div className="text-center">xG</div>
          <div className="text-left">{away.xg.toFixed(2)} xG</div>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-400">
          {info.date && <span>{fmtDateTime(info.date)}</span>}
          {info.stadium && <span>{info.stadium}{info.city ? ` (${info.city})` : ''}</span>}
          {info.referee && <span>{t('Árbitro:')} {info.referee}</span>}
          {info.attendance != null && <span>{t('Asistencia:')} {info.attendance}</span>}
          {data.weather && (
            <span>
              {data.weather.description}
              {data.weather.temperature != null ? ` · ${data.weather.temperature}°C` : ''}
              {data.weather.wind != null ? ` · ${t('viento')} ${data.weather.wind} km/h` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Highlights + MVP */}
      {(data.highlights || data.player_of_the_match) && (
        <Collapsible title={t('Highlights y MVP')} kicker={t('Resumen')} tone="rose">
          <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            {data.highlights && (
              <a
                href={data.highlights.url}
                target="_blank"
                rel="noreferrer"
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black/40"
              >
                {data.highlights.image ? (
                  <img
                    src={data.highlights.image}
                    alt={t('Highlights')}
                    className="h-44 w-full object-cover opacity-80 transition group-hover:opacity-100"
                  />
                ) : (
                  <div className="h-44 w-full bg-white/5" />
                )}
                <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600/90 text-xl text-white">
                    ▶
                  </span>
                </div>
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-sm font-semibold text-white">
                  {t('Highlights del partido')}
                </div>
              </a>
            )}
            {data.player_of_the_match && (
              <div className="flex flex-col justify-center rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
                <div className="text-[11px] uppercase tracking-wide text-amber-300">
                  {t('MVP del partido')}
                </div>
                <div className="mt-1 text-lg font-bold text-white">
                  {data.player_of_the_match.name}
                </div>
                <div className="text-sm text-slate-300">{data.player_of_the_match.team}</div>
                {data.player_of_the_match.rating && (
                  <div className="mt-2 inline-flex w-fit rounded-md bg-white/10 px-2 py-0.5 text-sm font-bold text-amber-200">
                    {data.player_of_the_match.rating}
                  </div>
                )}
              </div>
            )}
          </div>
        </Collapsible>
      )}

      {/* Estadísticas clave */}
      {keyStats.length > 0 && (
        <Collapsible title={t('Estadísticas clave')} kicker={t('Datos del partido')} tone="emerald">
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-5">
            {keyStats.map((s) => (
              <KeyStat key={s.key} stat={s} />
            ))}
          </div>
        </Collapsible>
      )}

      {/* Estadísticas comparadas */}
      {stats.length > 0 && (
        <Collapsible title={t('Estadísticas comparadas')} kicker={t('Comparativa')} tone="emerald">
          <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-2 truncate font-semibold" style={{ color: HOME_COLOR }}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: HOME_COLOR }} />
              <span className="truncate">{home.name}</span>
            </span>
            <span className="font-semibold uppercase tracking-wide text-slate-400">
              {t('Estadísticas')}
            </span>
            <span className="flex min-w-0 items-center justify-end gap-2 truncate font-semibold" style={{ color: AWAY_COLOR }}>
              <span className="truncate">{away.name}</span>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: AWAY_COLOR }} />
            </span>
          </div>
          {restGroups.map((group) => {
            const rows = stats.filter((s) => (s.group ?? statsGroupLabel) === group)
            return (
              <div key={group} className="mt-3">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {group}
                </div>
                <div className="divide-y divide-white/5">
                  {rows.map((s) => (
                    <StatRow key={s.key} stat={s} />
                  ))}
                </div>
              </div>
            )
          })}
        </Collapsible>
      )}

      {/* Zonas de ataque */}
      {data.attacking_zones && (
        <Collapsible title={t('Zonas de ataque')} kicker={t('Reparto por carril')} tone="cyan">
          <div className="grid gap-3 sm:grid-cols-2">
            <ZoneBar label={home.name} zone={data.attacking_zones.home} color={HOME_COLOR} />
            <ZoneBar label={away.name} zone={data.attacking_zones.away} color={AWAY_COLOR} />
          </div>
        </Collapsible>
      )}

      {/* Mapa de tiros */}
      {data.shots.length > 0 && (
        <Collapsible
          title={t('Mapa de tiros y xG')}
          kicker={t('Disparos')}
          tone="cyan"
          actions={<ShotMapLegend />}
        >
          <ShotMap data={data} />
        </Collapsible>
      )}

      {/* Jugadores */}
      {data.players.length > 0 && (
        <Collapsible title={t('Estadísticas de jugadores')} kicker={t('Plantillas')} tone="emerald">
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <PlayerTable title={home.name} color={HOME_COLOR} players={homePlayers} />
            <PlayerTable title={away.name} color={AWAY_COLOR} players={awayPlayers} />
          </div>
        </Collapsible>
      )}

      {/* Vista del entrenador */}
      <CoachView key={data.match_id} data={data} />
    </div>
  )
}
