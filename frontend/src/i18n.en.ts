/**
 * Diccionario inglés del frontend.
 *
 * La clave es el texto fuente tal como se escribe en español en el código de los
 * componentes (patrón gettext). Así el español vive junto a la interfaz y este
 * archivo concentra su traducción al inglés. Cualquier cadena que no aparezca
 * aquí se muestra sin cambios.
 */
export const EN: Record<string, string> = {
  // --- Shell / cabecera (App.tsx) ---
  'Datos de partido, tendencias tácticas y análisis histórico para preparar mejor cada encuentro.':
    'Match data, tactical trends and historical analysis to prepare for every fixture better.',
  'Temporada actual': 'Current season',
  'Modo entrenador': 'Coach mode',
  'Análisis histórico': 'Historical analysis',
  Local: 'Home',
  Visitante: 'Away',
  'Cargando datos del partido…': 'Loading match data…',
  'Temporada actual y modo entrenador: FotMob (partidos, tendencias, formaciones y métricas disponibles) · Análisis histórico: StatsBomb Open Data (eventos con posición, hasta 2023/24)':
    'Current season and coach mode: FotMob (matches, trends, formations and available metrics) · Historical analysis: StatsBomb Open Data (event data with positions, up to 2023/24)',

  // --- Colapsables globales (collapse.tsx) ---
  'Expandir todo': 'Expand all',
  'Colapsar todo': 'Collapse all',

  // --- Tema (theme.tsx) ---
  Claro: 'Light',
  Oscuro: 'Dark',
  Sistema: 'System',

  // --- Errores (ErrorNote / api.ts) ---
  Reintentar: 'Retry',
  'La IA devolvió un error.': 'The AI returned an error.',

  // --- Selector de partidos (MatchSelector.tsx) ---
  Competición: 'Competition',
  Clubes: 'Clubs',
  Selecciones: 'National teams',
  Equipo: 'Team',
  'Todos los equipos': 'All teams',
  'Partidos recientes': 'Recent matches',
  'cargando…': 'loading…',
  'No hay partidos para este filtro.': 'No matches for this filter.',

  // --- Panel de equipo (TeamPanel.tsx) ---
  Tiros: 'Shots',
  Goles: 'Goals',
  'Último tercio por carril': 'Final third by lane',
  Izquierda: 'Left',
  Centro: 'Centre',
  Derecha: 'Right',

  // --- Panel de temporada (SeasonPanel.tsx) ---
  Liga: 'League',
  Temporada: 'Season',
  PJ: 'Pld',
  'table::G': 'W',
  E: 'D',
  P: 'L',
  GF: 'GF',
  GC: 'GA',
  DG: 'GD',
  Pts: 'Pts',
  'media de la liga': 'league average',
  '(media {avg})': '(avg {avg})',
  Puntos: 'Points',
  'Goles a favor': 'Goals for',
  'Goles en contra': 'Goals against',
  'Diferencia de goles': 'Goal difference',
  Victorias: 'Wins',
  '{pos}º · {pts} pts': '{pos}. · {pts} pts',
  '{record} · {pts} pts': '{record} · {pts} pts',
  '{w}V · {d}E · {l}D': '{w}W · {d}D · {l}L',
  'Pulsa un equipo para ver su perfil y sus partidos.':
    'Tap a team to see its profile and matches.',
  'Selecciona un equipo de la tabla para ver su perfil y sus partidos.':
    'Select a team from the table to see its profile and matches.',
  'Pulsa un partido para ver highlights, estadísticas, jugadores y mapa de tiros.':
    'Tap a match to see highlights, statistics, players and shot map.',
  'Partidos jugados': 'Matches played',
  'Sin partidos jugados.': 'No matches played.',

  // --- Modo entrenador (CoachModePanel.tsx) ---
  'Espacio de análisis táctico': 'Tactical analysis workspace',
  'Detecta tendencias de ataque, comportamiento defensivo, estructuras usadas y disciplina a partir de partidos reales. Elige equipo y periodo para construir el informe.':
    'Detects attacking trends, defensive behaviour, structures used and discipline from real matches. Choose a team and period to build the report.',
  'Exportar informe (PDF)': 'Export report (PDF)',
  'Cargando equipos…': 'Loading teams…',
  Partidos: 'Matches',
  'Goles concedidos': 'Goals conceded',
  Diferencia: 'Difference',

  // --- Vista del entrenador (CoachView.tsx) ---
  'Perfil de rendimiento': 'Performance profile',
  Jugador: 'Player',
  'Media equipo': 'Team average',
  'Radar de rendimiento de {name}': 'Performance radar for {name}',
  Valoración: 'Rating',
  Pases: 'Passes',
  Creación: 'Creation',
  Duelos: 'Duels',
  Defensa: 'Defence',
  'Vista del entrenador: alineaciones, mapas de calor por jugador, momentum y detalle individual.':
    'Coach view: lineups, per-player heat maps, momentum and individual detail.',
  'Alineaciones y formación': 'Lineups and formation',
  'Once inicial': 'Starting eleven',
  'Mapa de calor por jugador': 'Per-player heat map',
  Movilidad: 'Movement',
  'Momentum del partido': 'Match momentum',
  Dominio: 'Dominance',
  'Informe individual': 'Individual report',
  'Jugador a jugador': 'Player by player',
  Izquierdo: 'Left',
  Derecho: 'Right',

  // --- Tendencias del equipo (TeamPatterns.tsx) ---
  'Posesión media': 'Average possession',
  'Precisión de pase': 'Pass accuracy',
  'Tiros a favor / contra': 'Shots for / against',
  'xG a favor / contra': 'xG for / against',
  'Centros precisos': 'Accurate crosses',
  'Balones largos precisos': 'Accurate long balls',
  Muestra: 'Sample',
  'Últimos 5': 'Last 5',
  'Últimos 10': 'Last 10',
  'Hasta 20': 'Up to 20',
  'Analizando equipo…': 'Analysing team…',
  'Data mining · Perfil táctico': 'Data mining · Tactical profile',
  '{analyzed} de {available} partidos analizados · temporada {season}':
    '{analyzed} of {available} matches analysed · season {season}',
  ' · {failed} partidos sin datos completos': ' · {failed} matches without complete data',
  'Todavía no hay partidos finalizados con datos suficientes para analizar.':
    'There are no finished matches with enough data to analyse yet.',
  'Por dónde ataca el equipo': 'Where the team attacks',
  'Por dónde atacan sus rivales': 'Where their opponents attack',
  'Confianza {confidence}': 'Confidence {confidence}',
  'Estructuras observadas': 'Observed structures',
  'Formación inicial reportada, no una inferencia del sistema':
    'Reported starting formation, not a system inference',
  'No hay formaciones disponibles en esta muestra.': 'No formations available in this sample.',
  '{matches} partidos · {share}%': '{matches} matches · {share}%',
  'Goles {a}–{b}': 'Goals {a}–{b}',
  '{pts} pts/partido observados': '{pts} pts/match observed',
  'Disciplina y balón parado': 'Discipline and set pieces',
  'Promedios por partido en la muestra seleccionada':
    'Averages per match in the selected sample',
  'Faltas cometidas': 'Fouls committed',
  'Tarjetas amarillas': 'Yellow cards',
  'Tarjetas rojas': 'Red cards',
  'Fueras de juego': 'Offsides',
  Córners: 'Corners',
  'xG a balón parado': 'xG from set pieces',
  'por partido': 'per match',
  'Evolución de ocasiones (xG)': 'Chance evolution (xG)',
  'Partidos ordenados del más antiguo al más reciente':
    'Matches ordered from oldest to most recent',
  'A favor': 'For',
  Concedido: 'Conceded',
  'Evolución del xG a favor y concedido': 'Evolution of xG for and conceded',
  '{opponent} · {date} · xG {forXg} a favor / {againstXg} concedido':
    '{opponent} · {date} · xG {forXg} for / {againstXg} conceded',
  '{n} partidos': '{n} matches',
  Posesión: 'Possession',
  'En casa': 'Home',
  'venue::Fuera': 'Away',
  'shot::Fuera': 'Off target',
  Fuera: 'Off target',

  // --- Preparación del partido (MatchPreparationPanel.tsx) ---
  'Lesión reportada': 'Injury reported',
  'Suspensión reportada': 'Suspension reported',
  'estado reportado': 'reported status',
  ' · FotMob prevé su regreso después del partido':
    ' · FotMob expect their return after the match',
  ' · no incluido en la propuesta por precaución; disponibilidad por confirmar':
    ' · not included in the proposal as a precaution; availability to be confirmed',
  ' · disponibilidad por confirmar': ' · availability to be confirmed',
  '{role} · titular en {n}% de la muestra': '{role} · starter in {n}% of the sample',
  '{n} min temporada': '{n} mins this season',
  '{n} min últimos 3 liga': '{n} mins last 3 league',
  '{n} min/partido': '{n} min/match',
  '{n} amarillas liga': '{n} yellow cards league',
  '{n} rojas liga': '{n} red cards league',
  '{n} goles/90': '{n} goals/90',
  '{n} asist./90': '{n} assists/90',
  '{n} pases': '{n} passes',
  '{n} entradas + intercepciones/90': '{n} tackles + interceptions/90',
  'carril {flank}': 'lane {flank}',
  'amenaza {n}/100': 'threat {n}/100',
  'tendencia {trend}': 'trend {trend}',
  'Valorar descanso o menos minutos': 'Consider resting or fewer minutes',
  'Vuelve de {from}': 'Returning from {from}',
  ' · {n} min últ. 3': ' · {n} mins last 3',
  'Revisar posible acumulación': 'Check possible accumulation',
  'Comprobar sanción vigente': 'Check current suspension',
  'No hay alineaciones recientes suficientes para proponer un XI.':
    'Not enough recent lineups to propose an XI.',
  'Alternativas frecuentes': 'Frequent alternatives',
  '{role} · {n}% de titularidades · {rating} de valoración media':
    '{role} · {n}% of starts · {rating} average rating',
  'Sin alternativas registradas en la muestra.': 'No alternatives recorded in the sample.',
  'Momentum por tramos · {team}': 'Momentum by phase · {team}',
  'Barra hacia la derecha = domina {team}; hacia la izquierda = le dominan.':
    'Bar right = they dominate {team}; bar left = they are dominated.',
  'Más fuerte: {strong}′ · más débil: {weak}′ · diferencia entre partidos {spread}':
    'Strongest: {strong}′ · weakest: {weak}′ · difference between matches {spread}',
  'Amenazas del rival': 'Opponent threats',
  'Jugadores más peligrosos del XI estimado (índice de amenaza 0-100 sobre la muestra).':
    'Most dangerous players in the estimated XI (threat index 0-100 over the sample).',
  '{role} · carril {flank} · {rating} valoración · tendencia {trend}':
    '{role} · lane {flank} · {rating} rating · trend {trend}',
  '{n} ocasiones creadas/90': '{n} chances created/90',
  'Plan de marcajes': 'Marking plan',
  'Marcador propuesto por carril: la banda del rival se invierte respecto a {own} (su izquierda la defiende nuestra derecha).':
    'Proposed marker by lane: the opponent flank is inverted relative to {own} (their left is defended by our right).',
  '{role} ({rival}) · carril {flank}': '{role} ({rival}) · lane {flank}',
  'lo marca': 'marked by',
  '{role} · carril {flank} · índice defensivo {idx}':
    '{role} · lane {flank} · defensive index {idx}',
  'Carril distinto: conviene reajustar la banda':
    'Different lane: it is advisable to readjust the flank',
  'En subida': 'Rising',
  'En bajada': 'Falling',
  'Vuelven de lesión o sanción': 'Returning from injury or suspension',
  '· {role} · vuelve de {from} · {n} min últ. 3':
    '· {role} · returning from {from} · {n} mins last 3',
  Ataque: 'Attack',
  Disciplina: 'Discipline',
  'Confianza {level}': 'Confidence {level}',
  'Precisión pase': 'Pass accuracy',
  'Tiros a favor': 'Shots for',
  'Tiros concedidos': 'Shots conceded',
  'xG a favor': 'xG for',
  'xG concedido': 'xG conceded',
  Faltas: 'Fouls',
  Amarillas: 'Yellow cards',
  'Tendencias · {n} partidos con datos': 'Trends · {n} matches with data',
  'Distribución de sus ataques': 'Their attacks distribution',
  'Goles encajados': 'Goals conceded',
  'Grandes ocasiones': 'Big chances',
  'Toques en área': 'Box touches',
  'Nosotros · {n} partidos': 'Us · {n} matches',
  'duelos ganados': 'duels won',
  'Rival · {n} partidos': 'Rival · {n} matches',
  'Barra hacia la izquierda = {ours}; hacia la derecha = {rival}. En negrita, quién domina cada indicador; las métricas defensivas se comparan a la inversa (menos es mejor).':
    'Bar left = {ours}; bar right = {rival}. In bold, who dominates each indicator; defensive metrics are compared in reverse (less is better).',
  Calendario: 'Calendar',
  'Preparación del partido': 'Match preparation',
  'Próximo partido y XI probable': 'Next match and probable XI',
  'El rival se toma automáticamente del calendario de la competición seleccionada.':
    'The opponent is taken automatically from the selected competition calendar.',
  'Próximo rival': 'Next opponent',
  'No se pudo generar el informe: {error}': 'Could not generate the report: {error}',
  'XI orientativo, estimado por titularidades, minutos y valoración de los últimos {n} partidos disponibles. Los minutos de temporada suman competiciones disponibles; tarjetas y carga reciente corresponden a esta liga. Las tarjetas no confirman por sí solas una sanción; revisa las bajas antes del partido.':
    'Indicative XI, estimated from starts, minutes and rating of the last {n} available matches. Season minutes add up the available competitions; cards and recent workload correspond to this league. Cards alone do not confirm a suspension; check the absences before the match.',
  '{a}/{b} partidos': '{a}/{b} matches',
  'XI habitual estimado': 'Estimated usual XI',
  Propuesta: 'Proposal',
  'Lectura táctica e informe del rival': 'Tactical reading and opponent report',
  Tendencias: 'Trends',
  'Lectura táctica propia': 'Own tactical reading',
  'Informe del rival': 'Opponent report',
  'Comparador cara a cara': 'Head-to-head comparison',
  'Nosotros vs Rival': 'Us vs Rival',
  'Amenazas y plan de marcajes': 'Threats and marking plan',
  'Estado de forma': 'Form status',
  'Racha y regresos': 'Run and returns',
  'Estado de forma propio': 'Own form status',
  'Estado de forma del rival': 'Opponent form status',

  // --- Plantilla (SquadPanel.tsx) ---
  Lesión: 'Injury',
  Suspensión: 'Suspension',
  Baja: 'Absence',
  '{n} min': '{n} min',
  'Sin minutos': 'No minutes',
  '{n} amarillas': '{n} yellow',
  '{n} rojas': '{n} red',
  '{n}% carga': '{n}% load',
  'Panel de mi plantilla': 'My squad panel',
  'Disponibilidad y carga': 'Availability and load',
  'Minutos de temporada, carga relativa, tarjetas y bajas de toda la plantilla para decidir quién necesita descanso o menos minutos.':
    'Season minutes, relative load, cards and absences across the whole squad to decide who needs a rest or fewer minutes.',
  '{n} partidos jugados': '{n} matches played',
  '1 jugador de baja': '1 player out',
  '{n} jugadores de baja': '{n} players out',
  'No se pudo cargar la plantilla: {error}': 'Could not load the squad: {error}',
  'regreso previsto': 'expected return',

  // --- Plan de partido con IA (MatchPlanPanel.tsx) ---
  'Plan de partido con IA': 'AI match plan',
  'Estrategia del analista': 'Analyst strategy',
  'El analista IA lee los patrones de tu equipo y del rival ya calculados y propone una estrategia para el partido. Solo interpreta los datos disponibles; no inventa cifras.':
    'The AI analyst reads the already-computed patterns of your team and the opponent and proposes a strategy for the match. It only interprets the available data; it does not invent figures.',
  'modelo local': 'local model',
  'Solo en tu ordenador con Ollama': 'Only on your computer with Ollama',
  'Esta función usa un modelo de IA local (Ollama): solo funciona cuando ejecutas la app en tu propio equipo, no en la versión publicada en la web.':
    'This feature uses a local AI model (Ollama): it only works when you run the app on your own machine, not in the version published on the web.',
  'Redactando…': 'Drafting…',
  'Volver a generar': 'Regenerate',
  'Generar plan de partido': 'Generate match plan',
  'La IA local (Ollama) no está disponible. Ábrela en tu equipo y recarga la página.':
    'The local AI (Ollama) is not available. Start it on your machine and reload the page.',
  'Instala el modelo con: ollama pull {model}': 'Install the model with: ollama pull {model}',
  'Preparando los datos y redactando el plan… El texto aparecerá aquí según se genere.':
    'Preparing the data and drafting the plan… The text will appear here as it is generated.',
  'No se pudo generar el plan: {error}': 'Could not generate the plan: {error}',
  'Recuperado de la caché, sin volver a generar': 'Retrieved from cache, without regenerating',
  'Generado con {model} · {seconds} s': 'Generated with {model} · {seconds} s',
  '· borrador automático a partir de los datos; revísalo antes de usarlo.':
    '· automatic draft based on the data; review it before using it.',

  // --- Detalle del partido (MatchDetail.tsx) ---
  Izq: 'L',
  Cen: 'C',
  Der: 'R',
  Nota: 'Rating',
  Min: 'Min',
  'player::G': 'G',
  A: 'A',
  '% Pases': 'Pass %',
  POR: 'GK',
  'Árbitro:': 'Referee:',
  'Asistencia:': 'Attendance:',
  viento: 'wind',
  'Highlights y MVP': 'Highlights and MVP',
  Resumen: 'Summary',
  Highlights: 'Highlights',
  'Highlights del partido': 'Match highlights',
  'MVP del partido': 'Match MVP',
  'Estadísticas clave': 'Key stats',
  'Datos del partido': 'Match data',
  'Estadísticas comparadas': 'Compared stats',
  Comparativa: 'Comparison',
  'Zonas de ataque': 'Attacking zones',
  'Reparto por carril': 'Split by lane',
  'Mapa de tiros y xG': 'Shot map and xG',
  Disparos: 'Shots',
  'Estadísticas de jugadores': 'Player stats',
  Estadísticas: 'Statistics',
  Plantillas: 'Squads',

  // --- Gráficos y componentes menores ---
  'Quién domina en cada tramo del partido según la presión y las ocasiones.':
    'Who dominates each spell of the match, based on pressure and chances.',
  'Entrenador:': 'Manager:',
  'Pasa el cursor sobre un jugador para ver su nombre y valoración. Color según nota.':
    'Hover over a player to see their name and rating. Colour by rating.',
  'FotMob no ofrece mapas de calor para este partido.':
    'FotMob does not provide heat maps for this match.',
  'Baja intensidad': 'Low intensity',
  Alta: 'High',
  muestras: 'samples',
  'Mapa de posiciones medias': 'Average positions map',
  'Mapa de tiros de {name}': 'Shot map for {name}',
  goles: 'goals',
  Gol: 'Goal',
  'A puerta': 'On target',
  Bloqueado: 'Blocked',
  'Sin datos de tiros para este partido.': 'No shot data for this match.',
}
