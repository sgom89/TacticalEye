export interface Competition {
  competition_id: number
  season_id: number
  name: string
  season: string
  label: string
  type: 'club' | 'international'
  year: number
}

export interface MatchSummary {
  match_id: number
  date: string
  home: string
  away: string
  home_score: number | null
  away_score: number | null
}

export interface PlayerPos {
  player: string
  short: string
  x: number
  y: number
}

export interface ChannelShare {
  left: number
  center: number
  right: number
}

export interface TeamInsights {
  team: string
  formation: string | null
  average_positions: PlayerPos[]
  channel_share: ChannelShare
  shots: number
  goals: number
  xg: number
}

export interface MatchInfo {
  match_id: number
  home: string
  away: string
  date: string
  competition: string
  home_score: number | null
  away_score: number | null
}

export interface Analysis {
  match: MatchInfo
  home: TeamInsights
  away: TeamInsights
}

// --- Temporada actual (FotMob) ---

export interface FmCompetition {
  league: string
  name: string
  season: string
  label: string
  current: boolean
}

export interface FmTeamRow {
  pos: number
  team: string
  team_id: number
  played: number
  w: number
  d: number
  l: number
  gf: number
  ga: number
  gd: number
  pts: number
}

export interface FmTable {
  league: string
  name: string
  season: string
  label: string
  teams: FmTeamRow[]
  averages: Record<string, number>
}

export interface FmMatch {
  match_id: number
  date: string
  home: string
  away: string
  home_id: number
  away_id: number
  home_score: number | null
  away_score: number | null
  finished: boolean
  started: boolean
}

export interface FmShot {
  team: 'home' | 'away'
  x: number
  y: number
  xg: number
  event: string
  situation: string
  player: string
  minute: number
  on_target: boolean
  blocked: boolean
  inside_box: boolean
}

export interface FmStat {
  group: string | null
  title: string
  key: string
  home: number
  away: number
  home_text: string
  away_text: string
}

export interface FmPlayerPhysics {
  top_speed: number | null
  distance: number | null
  running: number | null
  sprinting: number | null
  sprints: number | null
}

export interface FmDetailItem {
  label: string
  value: number | null
  total: number | null
}

export interface FmDetailGroup {
  group: string
  items: FmDetailItem[]
}

export interface FmPlayer {
  id: number
  name: string
  team_id: number
  team: string
  is_gk: boolean
  shirt: string | null
  rating: number | null
  minutes: number | null
  goals: number | null
  assists: number | null
  xa: number | null
  passes: number | null
  passes_total: number | null
  pass_pct: number | null
  chances_created: number | null
  defensive_actions: number | null
  physical: FmPlayerPhysics
  details: FmDetailGroup[]
  /** Puntos del mapa de calor (x, y) normalizados 0-100. */
  heatmap: number[][]
}

export interface FmMomentumPoint {
  minute: number
  value: number
}

export interface FmLineupPlayer {
  id: number
  name: string
  shirt: string | null
  rating: number | null
  x: number | null
  y: number | null
}

export interface FmLineupSide {
  formation: string | null
  coach: string | null
  starters: FmLineupPlayer[]
  subs: FmLineupPlayer[]
}

export interface FmLineups {
  home: FmLineupSide
  away: FmLineupSide
}

export interface FmWeather {
  temperature: number | null
  wind: number | null
  humidity: number | null
  precipitation: number | null
  description: string | null
}

export interface FmPatternMetrics {
  goals_for: number | null
  goals_against: number | null
  possession: number | null
  pass_accuracy: number | null
  shots_for: number | null
  shots_against: number | null
  xg_for: number | null
  xg_against: number | null
  long_balls: number | null
  crosses: number | null
  tackles: number | null
  interceptions: number | null
  clearances: number | null
  blocks: number | null
  box_touches: number | null
  big_chances: number | null
  fouls: number | null
  yellow_cards: number | null
  red_cards: number | null
  offsides: number | null
  corners: number | null
  xg_set_play: number | null
}

export interface FmPatternMatch {
  match_id: number
  date: string
  opponent: string
  venue: 'home' | 'away'
  goals_for: number | null
  goals_against: number | null
  possession: number | null
  pass_accuracy: number | null
  shots_for: number | null
  shots_against: number | null
  xg_for: number | null
  xg_against: number | null
  long_balls: number | null
  crosses: number | null
  tackles: number | null
  interceptions: number | null
  clearances: number | null
  blocks: number | null
  box_touches: number | null
  big_chances: number | null
  fouls: number | null
  yellow_cards: number | null
  red_cards: number | null
  offsides: number | null
  corners: number | null
  xg_set_play: number | null
  formation: string | null
  coach: string | null
  attack_zones: FmZone
  opponent_attack_zones: FmZone
}

export interface FmFormationUsage {
  formation: string
  matches: number
  share: number
  goals_for: number | null
  goals_against: number | null
  xg_for: number | null
  xg_against: number | null
  points_per_match: number | null
}

export interface FmTeamPatternInsight {
  kind: 'attack' | 'defense' | 'discipline'
  title: string
  text: string
  confidence: 'baja' | 'media' | 'alta'
}

export interface FmVenueSplit {
  matches: number
  goals_for: number | null
  goals_against: number | null
  possession: number | null
  xg_for: number | null
  xg_against: number | null
}

export interface FmTeamPatterns {
  league: string
  season: string
  team: { id: number; name: string }
  sample: { requested: number; analyzed: number; available: number; failed: number }
  metrics: FmPatternMetrics
  attack_zones: FmZone
  opponent_attack_zones: FmZone
  venue_splits: { home: FmVenueSplit; away: FmVenueSplit }
  formation_usage: FmFormationUsage[]
  coaches: string[]
  insights: FmTeamPatternInsight[]
  matches: FmPatternMatch[]
  method_note: string
}

export interface FmProbablePlayer {
  id: number
  name: string
  shirt: string | null
  role: string
  flank: string
  avg_y: number | null
  starts: number
  appearances: number
  starts_pct: number
  average_rating: number | null
  recent_rating: number | null
  previous_rating: number | null
  rating_trend: string
  average_minutes: number
  season_minutes: number | null
  minutes_last3: number
  yellow_cards: number | null
  red_cards: number | null
  availability: FmAvailability
  returning_from: string | null
  rest_advice: 'consider_less_minutes' | 'normal'
  goals_per90: number
  assists_per90: number
  xa_per90: number
  chances_created_per90: number
  threat_score: number
  pass_pct: number | null
  defensive_actions_per90: number
  defensive_index: number
  tackles_per90: number
  interceptions_per90: number
  recoveries_per90: number
}

export interface FmProbableAlternative {
  id: number
  name: string
  role: string
  flank: string
  avg_y: number | null
  starts: number
  starts_pct: number
  average_rating: number | null
  recent_rating: number | null
  rating_trend: string
  average_minutes: number
  season_minutes: number | null
  minutes_last3: number
  yellow_cards: number | null
  red_cards: number | null
  availability: FmAvailability
  returning_from: string | null
  rest_advice: 'consider_less_minutes' | 'normal'
  goals_per90: number
  assists_per90: number
  xa_per90: number
  chances_created_per90: number
  threat_score: number
  defensive_index: number
}

export interface FmThreat {
  id: number
  name: string
  role: string
  flank: string
  avg_y: number | null
  threat_score: number
  recent_rating: number | null
  rating_trend: string
  goals_per90: number
  assists_per90: number
  xa_per90: number
  chances_created_per90: number
  starts_pct: number
}

export interface FmFormWatchPlayer {
  name: string
  role: string
  recent_rating?: number | null
  returning_from?: string | null
  minutes_last3?: number
  starts_pct: number
}

export interface FmFormWatch {
  rising: FmFormWatchPlayer[]
  falling: FmFormWatchPlayer[]
  returning: FmFormWatchPlayer[]
}

export interface FmMarkingAssignment {
  threat: string
  threat_role: string
  threat_flank: string
  threat_score: number
  marker: string
  marker_role: string
  marker_flank: string
  marker_defensive_index: number
  same_flank: boolean
}

export interface FmAvailability {
  status: string
  reason: string | null
  expected_return: string | null
  confirmed_unavailable: boolean
  exclude_from_xi: boolean
  returning_from?: string | null
}

export interface FmProbableTeam {
  team: { id: number; name: string }
  sample: { requested: number; analyzed: number; available: number; failed: number }
  formation: string
  formation_matches: number
  formation_share: number
  formations: Array<{ formation: string; matches: number; share: number }>
  lineup: FmLineupSide
  players: FmProbablePlayer[]
  alternatives: FmProbableAlternative[]
  threats: FmThreat[]
  form_watch: FmFormWatch
  availability_alerts: Array<{
    id: number
    name: string
    status: string
    reason: string | null
    expected_return: string | null
    confirmed_unavailable: boolean
    exclude_from_xi: boolean
  }>
  method_note: string
}

export interface FmMomentumProfile {
  matches: number
  average?: number
  by_phase?: Record<string, number>
  strongest_phase?: string | null
  weakest_phase?: string | null
  first_15?: number | null
  last_15?: number | null
  per_match_spread?: number
}

export interface FmPreparationProfile {
  league: string
  season: string
  team: { id: number; name: string }
  sample: { analyzed: number; available: number }
  metrics: Partial<FmPatternMetrics>
  attack_zones: FmZone
  opponent_attack_zones: FmZone
  formations: Array<{ formation: string; matches: number; share: number }>
  coaches: string[]
  insights: FmTeamPatternInsight[]
  momentum: FmMomentumProfile
}

export interface FmMatchPreparation {
  league: string
  season: string
  sample_limit: number
  next_match: {
    match_id: number
    date: string
    utc_time: string | null
    home: string
    away: string
    home_id: number
    away_id: number
    venue: 'home' | 'away'
  }
  team: FmProbableTeam
  opponent: FmProbableTeam
  team_profile: FmPreparationProfile
  opponent_profile: FmPreparationProfile
  marking_plan: FmMarkingAssignment[]
}

export interface FmSquadPlayer {
  id: number
  name: string
  shirt: number | null
  position: string | null
  age: number | null
  country: string | null
  season_minutes: number | null
  appearances: number
  average_minutes: number
  load_index: number | null
  yellow_cards: number
  red_cards: number
  availability: FmAvailability
}

export interface FmSquadGroup {
  key: string
  title: string
  players: FmSquadPlayer[]
}

export interface FmSquadOverview {
  league: string
  season: string
  team: { id: number; name: string }
  matches_played: number
  next_match: FmMatchPreparation['next_match'] | null
  groups: FmSquadGroup[]
  availability_alerts: FmProbableTeam['availability_alerts']
  method_note: string
}

export interface FmZone {
  left: number
  center: number
  right: number
}

export interface AiStatus {
  available: boolean
  host: string
  model: string
  model_installed: boolean
  models: string[]
}

export interface FmMatchPlan {
  plan: string
  model: string
  generated_at: string
  elapsed_ms: number
  cached?: boolean
}

export interface FmMatchDetail {
  match_id: number
  league: string | null
  round: string | null
  info: {
    date: string | null
    stadium: string | null
    city: string | null
    referee: string | null
    attendance: number | null
  }
  highlights: { url: string; image: string | null } | null
  weather: FmWeather | null
  home: { id: number; name: string; goals: number; xg: number }
  away: { id: number; name: string; goals: number; xg: number }
  shots: FmShot[]
  team_stats: FmStat[]
  players: FmPlayer[]
  lineups: FmLineups | null
  momentum: FmMomentumPoint[]
  attacking_zones: { home: FmZone; away: FmZone } | null
  player_of_the_match: { name: string; team: string; rating: string } | null
}
