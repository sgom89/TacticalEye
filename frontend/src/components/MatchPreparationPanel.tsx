import { useEffect, useState } from 'react'
import { api } from '../api'
import type {
  FmMarkingAssignment,
  FmMatchPreparation,
  FmPatternMetrics,
  FmPreparationProfile,
  FmProbableTeam,
  FmTeamPatternInsight,
  FmZone,
} from '../types'
import { useI18n, useT } from '../i18n'
import Formation from './Formation'
import Collapsible from './Collapsible'
import MatchPlanPanel from './MatchPlanPanel'
import ErrorNote from './ErrorNote'
import Skeleton from './Skeleton'

function number(value: number | null | undefined, digits = 1, suffix = '') {
  return value == null ? '—' : `${value.toFixed(digits)}${suffix}`
}

function availabilityLabel(status: string) {
  if (status === 'injury_reported') return 'Lesión reportada'
  if (status === 'suspension_reported') return 'Suspensión reportada'
  return ''
}

function PlayerList({ report, name }: { report: FmProbableTeam; name: string }) {
  const t = useT()
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-white">{name}</h4>
        <span className="rounded-md bg-white/5 px-2 py-1 text-[11px] font-semibold text-emerald-200">
          {report.formation}
        </span>
      </div>
      {report.availability_alerts.length > 0 && (
        <div className="mb-3 space-y-1 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-2">
          {report.availability_alerts.map((alert) => (
            <p key={alert.id} className="text-[10px] leading-relaxed text-amber-100/80">
              <strong>{alert.name}:</strong> {t(availabilityLabel(alert.status)) || alert.reason || t('estado reportado')}
              {alert.confirmed_unavailable
                ? t(' · FotMob prevé su regreso después del partido')
                : alert.exclude_from_xi
                  ? t(' · no incluido en la propuesta por precaución; disponibilidad por confirmar')
                  : t(' · disponibilidad por confirmar')}
              {alert.expected_return ? ` (${alert.expected_return})` : ''}
            </p>
          ))}
        </div>
      )}
      {report.players.length ? (
        <div className="space-y-2">
          {report.players.map((player, index) => (
            <article key={player.id} className="rounded-lg border border-white/5 bg-white/[0.025] px-3 py-2">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-100">
                    <span className="mr-1.5 text-slate-500">{player.shirt ?? index + 1}</span>
                    {player.name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {t('{role} · titular en {n}% de la muestra', { role: player.role, n: player.starts_pct })}
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold tabular-nums text-amber-200">
                  {number(player.average_rating)}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] tabular-nums text-slate-400">
                <span>{t('{n} min temporada', { n: number(player.season_minutes, 0) })}</span>
                <span>{t('{n} min últimos 3 liga', { n: number(player.minutes_last3, 0) })}</span>
                <span>{t('{n} min/partido', { n: number(player.average_minutes, 0) })}</span>
                <span className={player.yellow_cards != null && player.yellow_cards >= 4 ? 'text-amber-200' : ''}>
                  {t('{n} amarillas liga', { n: number(player.yellow_cards, 0) })}
                </span>
                <span className={player.red_cards ? 'text-rose-300' : ''}>
                  {t('{n} rojas liga', { n: number(player.red_cards, 0) })}
                </span>
                <span>{t('{n} goles/90', { n: number(player.goals_per90, 2) })}</span>
                <span>{t('{n} asist./90', { n: number(player.assists_per90, 2) })}</span>
                <span>{t('{n} pases', { n: number(player.pass_pct, 0, '%') })}</span>
                <span>{t('{n} entradas + intercepciones/90', { n: number(player.tackles_per90 + player.interceptions_per90, 1) })}</span>
                <span>{t('carril {flank}', { flank: player.flank })}</span>
                <span className="text-rose-200">{t('amenaza {n}/100', { n: player.threat_score })}</span>
                <span>{t('tendencia {trend}', { trend: player.rating_trend })}</span>
              </div>
              {(player.rest_advice === 'consider_less_minutes'
                || availabilityLabel(player.availability.status)
                || player.returning_from
                || (player.yellow_cards != null && player.yellow_cards >= 4)
                || (player.red_cards != null && player.red_cards > 0)) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {player.rest_advice === 'consider_less_minutes' && (
                    <span className="rounded bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">
                      {t('Valorar descanso o menos minutos')}
                    </span>
                  )}
                  {player.returning_from && (
                    <span className="rounded bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">
                      {t('Vuelve de {from}', { from: player.returning_from })}
                      {player.minutes_last3 ? t(' · {n} min últ. 3', { n: number(player.minutes_last3, 0) }) : ''}
                    </span>
                  )}
                  {availabilityLabel(player.availability.status) && (
                    <span className="rounded bg-amber-400/10 px-2 py-1 text-[10px] text-amber-200">
                      {t(availabilityLabel(player.availability.status))}
                      {player.availability.expected_return ? ` · ${player.availability.expected_return}` : ''}
                    </span>
                  )}
                  {player.yellow_cards != null && player.yellow_cards >= 4 && (
                    <span className="rounded bg-amber-400/10 px-2 py-1 text-[10px] text-amber-200">
                      {t('Revisar posible acumulación')}
                    </span>
                  )}
                  {player.red_cards != null && player.red_cards > 0 && (
                    <span className="rounded bg-rose-400/10 px-2 py-1 text-[10px] text-rose-200">
                      {t('Comprobar sanción vigente')}
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-lg bg-black/15 px-3 py-5 text-center text-xs text-slate-500">
          {t('No hay alineaciones recientes suficientes para proponer un XI.')}
        </p>
      )}
      <div className="mt-3 border-t border-white/5 pt-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          {t('Alternativas frecuentes')}
        </div>
        {report.alternatives.length ? (
          <div className="flex flex-wrap gap-1.5">
            {report.alternatives.map((player) => (
              <span
                key={player.id}
                title={t('{role} · {n}% de titularidades · {rating} de valoración media', {
                  role: player.role,
                  n: player.starts_pct,
                  rating: number(player.average_rating),
                })}
                className="rounded-md border border-white/5 bg-white/[0.03] px-2 py-1 text-[10px] text-slate-300"
              >
                {player.name} <span className="text-slate-500">· {player.role}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-600">{t('Sin alternativas registradas en la muestra.')}</p>
        )}
      </div>
    </div>
  )
}

function LaneBars({ title, zone }: { title: string; zone: FmZone }) {
  const t = useT()
  const lanes: Array<[keyof FmZone, string]> = [
    ['left', t('Izquierda')],
    ['center', t('Centro')],
    ['right', t('Derecha')],
  ]
  return (
    <div className="mt-3">
      <div className="mb-2 text-[10px] font-semibold text-slate-400">{title}</div>
      <div className="space-y-1.5">
        {lanes.map(([key, label]) => (
          <div key={key} className="grid grid-cols-[56px_minmax(0,1fr)_34px] items-center gap-2 text-[10px]">
            <span className="text-slate-500">{label}</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-300"
                style={{ width: `${Math.max(0, Math.min(100, zone[key]))}%` }}
              />
            </div>
            <span className="text-right tabular-nums text-slate-300">{number(zone[key], 0, '%')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function MomentumBars({ profile }: { profile: FmPreparationProfile }) {
  const t = useT()
  const momentum = profile.momentum
  if (!momentum || !momentum.matches || !momentum.by_phase) return null
  const entries = Object.entries(momentum.by_phase).sort(
    (a, b) => Number.parseInt(a[0], 10) - Number.parseInt(b[0], 10),
  )
  const maxAbs = Math.max(...entries.map(([, value]) => Math.abs(value)), 1)
  return (
    <div className="mt-3 border-t border-white/5 pt-3">
      <div className="mb-1 text-[10px] font-semibold text-slate-400">
        {t('Momentum por tramos · {team}', { team: profile.team.name })}
      </div>
      <p className="mb-2 text-[9px] text-slate-500">
        {t('Barra hacia la derecha = domina {team}; hacia la izquierda = le dominan.', { team: profile.team.name })}
      </p>
      <div className="space-y-1.5">
        {entries.map(([key, value]) => {
          const width = (Math.abs(value) / maxAbs) * 50
          return (
            <div key={key} className="grid grid-cols-[42px_minmax(0,1fr)_40px] items-center gap-2 text-[10px]">
              <span className="text-slate-500">{key}′</span>
              <div className="relative h-1.5 rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                <div
                  className={`absolute inset-y-0 rounded-full ${value >= 0 ? 'bg-emerald-400/70' : 'bg-rose-400/70'}`}
                  style={
                    value >= 0
                      ? { left: '50%', width: `${width}%` }
                      : { right: '50%', width: `${width}%` }
                  }
                />
              </div>
              <span className="text-right tabular-nums text-slate-300">{value.toFixed(1)}</span>
            </div>
          )
        })}
      </div>
      {momentum.strongest_phase && (
        <p className="mt-1.5 text-[10px] text-slate-500">
          {t('Más fuerte: {strong}′ · más débil: {weak}′ · diferencia entre partidos {spread}', {
            strong: momentum.strongest_phase,
            weak: momentum.weakest_phase ?? '',
            spread: number(momentum.per_match_spread, 1),
          })}
        </p>
      )}
    </div>
  )
}

function ThreatsCard({ report }: { report: FmProbableTeam }) {
  const t = useT()
  const threats = report.threats ?? []
  if (!threats.length) return null
  return (
    <div className="surface min-w-0 rounded-xl border border-rose-400/15 p-4">
      <div className="text-sm font-semibold text-white">{t('Amenazas del rival')}</div>
      <p className="mb-3 text-[10px] leading-relaxed text-slate-500">
        {t('Jugadores más peligrosos del XI estimado (índice de amenaza 0-100 sobre la muestra).')}
      </p>
      <div className="space-y-2">
        {threats.map((threat) => (
          <div key={threat.id} className="rounded-lg border border-white/5 bg-black/10 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-slate-100">{threat.name}</span>
              <span className="shrink-0 rounded bg-rose-400/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-rose-200">
                {threat.threat_score}/100
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {t('{role} · carril {flank} · {rating} valoración · tendencia {trend}', {
                role: threat.role,
                flank: threat.flank,
                rating: number(threat.recent_rating, 2),
                trend: threat.rating_trend,
              })}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] tabular-nums text-slate-400">
              <span>{t('{n} goles/90', { n: number(threat.goals_per90, 2) })}</span>
              <span>{t('{n} asist./90', { n: number(threat.assists_per90, 2) })}</span>
              <span>{number(threat.xa_per90, 2)} xA/90</span>
              <span>{t('{n} ocasiones creadas/90', { n: number(threat.chances_created_per90, 2) })}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function MarkingPlanCard({
  plan,
  ownName,
  rivalName,
}: {
  plan: FmMarkingAssignment[]
  ownName: string
  rivalName: string
}) {
  const t = useT()
  if (!plan.length) return null
  return (
    <div className="surface min-w-0 rounded-xl border border-cyan-400/15 p-4">
      <div className="text-sm font-semibold text-white">{t('Plan de marcajes')}</div>
      <p className="mb-3 text-[10px] leading-relaxed text-slate-500">
        {t('Marcador propuesto por carril: la banda del rival se invierte respecto a {own} (su izquierda la defiende nuestra derecha).', { own: ownName })}
      </p>
      <div className="space-y-2">
        {plan.map((item, index) => (
          <div key={`${item.threat}-${index}`} className="rounded-lg border border-white/5 bg-black/10 px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate font-semibold text-rose-200">{item.threat}</span>
              <span className="shrink-0 text-[10px] tabular-nums text-slate-500">
                {t('amenaza {n}/100', { n: item.threat_score })}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {t('{role} ({rival}) · carril {flank}', { role: item.threat_role, rival: rivalName, flank: item.threat_flank })}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px]">
              <span className="text-slate-500">{t('lo marca')}</span>
              <span className="font-semibold text-emerald-200">{item.marker}</span>
              <span className="text-[10px] text-slate-500">
                {t('{role} · carril {flank} · índice defensivo {idx}', { role: item.marker_role, flank: item.marker_flank, idx: number(item.marker_defensive_index, 1) })}
              </span>
            </div>
            {!item.same_flank && (
              <div className="mt-1 text-[10px] text-amber-200">
                {t('Carril distinto: conviene reajustar la banda')}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function FormWatchCard({ report, title }: { report: FmProbableTeam; title: string }) {
  const t = useT()
  const watch = report.form_watch
  if (!watch) return null
  const { rising, falling, returning } = watch
  if (!rising.length && !falling.length && !returning.length) return null
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-4">
      <div className="mb-3 text-sm font-semibold text-white">{title}</div>
      <div className="space-y-3">
        {rising.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
              {t('En subida')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rising.map((player) => (
                <span
                  key={player.name}
                  className="rounded-md border border-emerald-400/20 bg-emerald-400/[0.06] px-2 py-1 text-[10px] text-emerald-100"
                >
                  {player.name} <span className="text-emerald-300/70">· {player.role} · {number(player.recent_rating, 2)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {falling.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
              {t('En bajada')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {falling.map((player) => (
                <span
                  key={player.name}
                  className="rounded-md border border-amber-400/20 bg-amber-400/[0.06] px-2 py-1 text-[10px] text-amber-100"
                >
                  {player.name} <span className="text-amber-300/70">· {player.role} · {number(player.recent_rating, 2)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {returning.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
              {t('Vuelven de lesión o sanción')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {returning.map((player) => (
                <span
                  key={player.name}
                  className="rounded-md border border-cyan-400/20 bg-cyan-400/[0.06] px-2 py-1 text-[10px] text-cyan-100"
                >
                  {player.name}{' '}
                  <span className="text-cyan-300/70">
                    {t('· {role} · vuelve de {from} · {n} min últ. 3', { role: player.role ?? '', from: player.returning_from ?? '', n: number(player.minutes_last3, 0) })}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const INSIGHT_KIND: Record<FmTeamPatternInsight['kind'], { label: string; tone: string }> = {
  attack: { label: 'Ataque', tone: 'bg-cyan-400/10 text-cyan-200' },
  defense: { label: 'Defensa', tone: 'bg-emerald-400/10 text-emerald-200' },
  discipline: { label: 'Disciplina', tone: 'bg-amber-400/10 text-amber-200' },
}

function InsightsList({ insights, title }: { insights: FmTeamPatternInsight[]; title: string }) {
  const t = useT()
  if (!insights.length) return null
  return (
    <div className="mt-3 border-t border-white/5 pt-3">
      <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </div>
      <ul className="space-y-2">
        {insights.map((insight, index) => (
          <li
            key={`${insight.kind}-${index}`}
            className="rounded-lg border border-white/5 bg-black/10 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${INSIGHT_KIND[insight.kind].tone}`}>
                {t(INSIGHT_KIND[insight.kind].label)}
              </span>
              <span className="truncate text-[11px] font-semibold text-slate-100">{insight.title}</span>
              <span className="ml-auto shrink-0 text-[9px] uppercase tracking-wide text-slate-500">
                {t('Confianza {level}', { level: insight.confidence })}
              </span>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{insight.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ScoutingCard({
  profile,
  insightsTitle,
}: {
  profile: FmPreparationProfile
  insightsTitle: string
}) {
  const t = useT()
  const metrics: Array<[string, keyof FmPatternMetrics, number, string]> = [
    [t('Posesión'), 'possession', 0, '%'],
    [t('Precisión pase'), 'pass_accuracy', 0, '%'],
    [t('Tiros a favor'), 'shots_for', 1, ''],
    [t('Tiros concedidos'), 'shots_against', 1, ''],
    [t('xG a favor'), 'xg_for', 2, ''],
    [t('xG concedido'), 'xg_against', 2, ''],
    [t('Faltas'), 'fouls', 1, ''],
    [t('Amarillas'), 'yellow_cards', 1, ''],
  ]
  return (
    <div className="surface min-w-0 rounded-xl border border-white/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-white">{profile.team.name}</h4>
          <p className="text-[10px] text-slate-500">
            {t('Tendencias · {n} partidos con datos', { n: profile.sample.analyzed })}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {profile.formations.slice(0, 2).map((item) => (
            <span key={item.formation} className="rounded bg-white/5 px-1.5 py-1 text-[10px] text-slate-300">
              {item.formation} · {item.share}%
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {metrics.map(([label, key, digits, suffix]) => (
          <div key={key} className="flex min-w-0 items-center justify-between gap-2 border-b border-white/5 pb-1.5 text-[11px]">
            <span className="truncate text-slate-500">{label}</span>
            <strong className="shrink-0 tabular-nums text-slate-200">
              {number(profile.metrics[key], digits, suffix)}
            </strong>
          </div>
        ))}
      </div>
      <LaneBars title={t('Distribución de sus ataques')} zone={profile.attack_zones} />
      <LaneBars title={t('Por dónde atacan sus rivales')} zone={profile.opponent_attack_zones} />
      <MomentumBars profile={profile} />
      <InsightsList insights={profile.insights} title={insightsTitle} />
    </div>
  )
}

// Métricas del comparador cara a cara: [etiqueta, clave, decimales, sufijo, ¿más alto es mejor?]
const VERSUS_METRICS: Array<[string, keyof FmPatternMetrics, number, string, boolean]> = [
  ['Goles a favor', 'goals_for', 1, '', true],
  ['Goles encajados', 'goals_against', 1, '', false],
  ['Posesión', 'possession', 0, '%', true],
  ['Precisión de pase', 'pass_accuracy', 0, '%', true],
  ['Tiros a favor', 'shots_for', 1, '', true],
  ['Tiros concedidos', 'shots_against', 1, '', false],
  ['xG a favor', 'xg_for', 2, '', true],
  ['xG concedido', 'xg_against', 2, '', false],
  ['Grandes ocasiones', 'big_chances', 1, '', true],
  ['Toques en área', 'box_touches', 1, '', true],
  ['Córners', 'corners', 1, '', true],
  ['Faltas cometidas', 'fouls', 1, '', false],
]

/** Comparador cara a cara: los mismos indicadores de ambos equipos, cara a cara. */
function VersusCard({ report }: { report: FmMatchPreparation }) {
  const t = useT()
  const ours = report.team_profile
  const rival = report.opponent_profile

  const rows = VERSUS_METRICS.map(([label, key, digits, suffix, higherIsBetter]) => {
    const ourValue = ours.metrics[key]
    const rivalValue = rival.metrics[key]
    let winner: 'ours' | 'rival' | 'tie' | null = null
    if (ourValue != null && rivalValue != null) {
      if (ourValue === rivalValue) winner = 'tie'
      else if (ourValue > rivalValue === higherIsBetter) winner = 'ours'
      else winner = 'rival'
    }
    const max = Math.max(ourValue ?? 0, rivalValue ?? 0) || 1
    return {
      key,
      label,
      digits,
      suffix,
      ourValue,
      rivalValue,
      winner,
      ourWidth: Math.min(50, ((ourValue ?? 0) / max) * 50),
      rivalWidth: Math.min(50, ((rivalValue ?? 0) / max) * 50),
    }
  })

  const dueled = rows.filter((row) => row.winner != null)
  const ourWins = dueled.filter((row) => row.winner === 'ours').length
  const rivalWins = dueled.filter((row) => row.winner === 'rival').length

  return (
    <div className="surface min-w-0 rounded-xl border border-violet-400/15 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-emerald-200">{ours.team.name}</div>
          <div className="text-[10px] text-slate-500">{t('Nosotros · {n} partidos', { n: ours.sample.analyzed })}</div>
        </div>
        <div className="shrink-0 text-center">
          <div className="text-lg font-bold tabular-nums leading-none text-white">
            {ourWins}
            <span className="px-1 text-slate-600">–</span>
            {rivalWins}
          </div>
          <div className="mt-0.5 text-[9px] uppercase tracking-wide text-slate-500">
            {t('duelos ganados')}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="truncate text-xs font-semibold text-rose-200">{rival.team.name}</div>
          <div className="text-[10px] text-slate-500">{t('Rival · {n} partidos', { n: rival.sample.analyzed })}</div>
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        {t('Barra hacia la izquierda = {ours}; hacia la derecha = {rival}. En negrita, quién domina cada indicador; las métricas defensivas se comparan a la inversa (menos es mejor).', { ours: ours.team.name, rival: rival.team.name })}
      </p>
      <div className="mt-3 space-y-2.5">
        {rows.map((row) => {
          const ourClass =
            row.winner === 'ours'
              ? 'font-bold text-emerald-200'
              : row.winner === 'rival'
                ? 'text-slate-500'
                : 'text-slate-300'
          const rivalClass =
            row.winner === 'rival'
              ? 'font-bold text-rose-200'
              : row.winner === 'ours'
                ? 'text-slate-500'
                : 'text-slate-300'
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center gap-2 text-[10px]">
                <span className={`w-14 shrink-0 tabular-nums ${ourClass}`}>
                  {number(row.ourValue, row.digits, row.suffix)}
                </span>
                <span className="min-w-0 flex-1 truncate text-center text-slate-500">{t(row.label)}</span>
                <span className={`w-14 shrink-0 text-right tabular-nums ${rivalClass}`}>
                  {number(row.rivalValue, row.digits, row.suffix)}
                </span>
              </div>
              <div className="relative h-1.5 rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                {row.ourValue != null && (
                  <div
                    className="absolute inset-y-0 rounded-l-full bg-emerald-400/70"
                    style={{ right: '50%', width: `${row.ourWidth}%` }}
                  />
                )}
                {row.rivalValue != null && (
                  <div
                    className="absolute inset-y-0 rounded-r-full bg-rose-400/70"
                    style={{ left: '50%', width: `${row.rivalWidth}%` }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function MatchPreparationPanel({
  league,
  season,
  team,
  limit,
}: {
  league: string
  season: string
  team: { team_id: number; team: string }
  limit: number
}) {
  const { t, locale } = useI18n()
  const requestLimit = Math.min(limit, 10)
  const [result, setResult] = useState<{
    key: string
    report?: FmMatchPreparation
    error?: string
  } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${league}|${season}|${team.team_id}|${requestLimit}`
  const currentResult = result?.key === requestKey ? result : null
  const report = currentResult?.report ?? null
  const error = currentResult?.error ?? null
  const loading = !currentResult

  useEffect(() => {
    let cancelled = false
    api
      .fotmobMatchPreparation(league, season, team.team_id, requestLimit)
      .then((result) => {
        if (!cancelled) setResult({ key: requestKey, report: result })
      })
      .catch((reason) => {
        if (!cancelled) setResult({ key: requestKey, error: String(reason) })
      })
    return () => {
      cancelled = true
    }
  }, [league, season, team.team_id, requestKey, requestLimit, attempt])

  function retry() {
    setResult(null)
    setAttempt((value) => value + 1)
  }

  const opponentName = report
    ? report.next_match.home_id === team.team_id
      ? report.next_match.away
      : report.next_match.home
    : t('Calendario')
  const kickoff = report?.next_match.utc_time
    ? new Date(report.next_match.utc_time)
    : report?.next_match.date
      ? new Date(`${report.next_match.date}T00:00:00Z`)
      : null
  const kickoffDate = kickoff
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(kickoff)
    : ''
  const kickoffTime = report?.next_match.utc_time && kickoff
    ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(kickoff)
    : ''

  return (
    <Collapsible
      title={t('Preparación del partido')}
      kicker={t('Próximo partido y XI probable')}
      tone="emerald"
      subtitle={t('El rival se toma automáticamente del calendario de la competición seleccionada.')}
      meta={
        <span className="mt-2 inline-flex flex-col rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-left">
          <span className="text-[10px] uppercase tracking-wide text-slate-500">{t('Próximo rival')}</span>
          <span className="mt-0.5 text-sm font-semibold text-white">{opponentName}</span>
          {report && (
            <span className="mt-0.5 text-[10px] text-slate-400">
              {kickoffDate}{kickoffTime ? ` · ${kickoffTime} UTC` : ''}
              {' · '}{report.next_match.venue === 'home' ? t('Local') : t('Visitante')}
            </span>
          )}
        </span>
      }
    >
      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}
      {error && (
        <ErrorNote onRetry={retry}>{t('No se pudo generar el informe: {error}', { error })}</ErrorNote>
      )}
      {report && (
        <>
          <div className="rounded-lg border border-amber-300/15 bg-amber-300/[0.04] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
            {t('XI orientativo, estimado por titularidades, minutos y valoración de los últimos {n} partidos disponibles. Los minutos de temporada suman competiciones disponibles; tarjetas y carga reciente corresponden a esta liga. Las tarjetas no confirman por sí solas una sanción; revisa las bajas antes del partido.', { n: report.sample_limit })}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 sm:grid-cols-4">
            {[report.team, report.opponent].map((item) => (
              <div key={item.team.id} className="rounded-lg border border-white/5 bg-black/10 px-3 py-2">
                <span className="font-semibold text-slate-300">{item.team.name}</span>
                <span className="ml-2">{t('{a}/{b} partidos', { a: item.sample.analyzed, b: item.sample.available })}</span>
              </div>
            ))}
          </div>
          <Collapsible title={t('Alineaciones y formación')} kicker={t('Once inicial')} tone="emerald">
            <Formation
              home={report.team.lineup}
              away={report.opponent.lineup}
              homeName={report.team.team.name}
              awayName={report.opponent.team.name}
            />
          </Collapsible>
          <Collapsible title={t('XI habitual estimado')} kicker={t('Propuesta')} tone="emerald">
            <div className="grid min-w-0 gap-3 xl:grid-cols-2">
              <PlayerList report={report.team} name={report.team.team.name} />
              <PlayerList report={report.opponent} name={report.opponent.team.name} />
            </div>
          </Collapsible>
          <Collapsible title={t('Lectura táctica e informe del rival')} kicker={t('Tendencias')} tone="cyan">
            <div className="grid min-w-0 gap-3 xl:grid-cols-2">
              <ScoutingCard profile={report.team_profile} insightsTitle={t('Lectura táctica propia')} />
              <ScoutingCard profile={report.opponent_profile} insightsTitle={t('Informe del rival')} />
            </div>
          </Collapsible>
          <Collapsible title={t('Comparador cara a cara')} kicker={t('Nosotros vs Rival')} tone="violet">
            <VersusCard report={report} />
          </Collapsible>
          <Collapsible title={t('Amenazas y plan de marcajes')} kicker={t('Duelos')} tone="rose">
            <div className="grid min-w-0 gap-3 xl:grid-cols-2">
              <ThreatsCard report={report.opponent} />
              <MarkingPlanCard
                plan={report.marking_plan ?? []}
                ownName={report.team.team.name}
                rivalName={report.opponent.team.name}
              />
            </div>
          </Collapsible>
          <Collapsible title={t('Estado de forma')} kicker={t('Racha y regresos')} tone="amber">
            <div className="grid min-w-0 gap-3 xl:grid-cols-2">
              <FormWatchCard report={report.team} title={t('Estado de forma propio')} />
              <FormWatchCard report={report.opponent} title={t('Estado de forma del rival')} />
            </div>
          </Collapsible>
          <p className="rounded-lg border border-white/5 bg-black/10 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
            {report.team.method_note}
          </p>
        </>
      )}
      <MatchPlanPanel league={league} season={season} team={team} limit={requestLimit} />
    </Collapsible>
  )
}
