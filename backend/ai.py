"""Capa de IA: narra hechos ya calculados, nunca los calcula.

Regla del proyecto: el motor determinista (analytics.py / fotmob.py) obtiene y
calcula los datos. Esta capa solo los redacta con un modelo local de Ollama para
proponer un plan de partido, sin inventar cifras ni jugadores.
"""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from datetime import datetime, timezone

import requests

from . import i18n

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen3:latest")
OLLAMA_TIMEOUT = int(os.environ.get("OLLAMA_TIMEOUT", "600"))


def _system_prompt() -> str:
    """Instrucciones del sistema en el idioma de la petición (es/en)."""
    if i18n.current_lang() == "en":
        return (
            "You are a football tactical analyst assisting a professional coaching staff "
            "in preparing the upcoming match. You write in English, with a professional, "
            "clear and cautious tone, like an assistant who has already watched the videos "
            "and the data.\n"
            "Strict rules:\n"
            "- Work ONLY with the data that appears in the report. Do not invent figures, "
            "names, players, results or statistics that are not there.\n"
            "- If a piece of data is scarce or missing, say so or do not use it; never "
            "assume it.\n"
            "- Do not present anything as certainty: use expressions such as «it is "
            "observed», «tends to», «suggests», «worth watching».\n"
            "- Cards do NOT confirm suspensions: state only the risk, never a certain "
            "absence.\n"
            "- Do not mention xG if that figure does not appear in the report.\n"
            "- Be specific with players: when talking about marking or substitutions, name "
            "the concrete players that appear in the report; do not say «a forward» or "
            "«someone».\n"
            "- Format: headings with «## » and bullets with «- ». Do not use bold or italics."
        )
    return (
        "Eres un analista táctico de fútbol que asiste a un cuerpo técnico profesional "
        "para preparar el próximo partido. Escribes en español, con tono profesional, "
        "claro y prudente, como un ayudante que ya ha visto los vídeos y los datos.\n"
        "Reglas estrictas:\n"
        "- Trabaja ÚNICAMENTE con los datos que aparecen en el informe. No inventes cifras, "
        "nombres, jugadores, resultados ni estadísticas que no estén.\n"
        "- Si un dato es escaso o falta, dilo o no lo uses; nunca lo supongas.\n"
        "- No presentes nada como certeza: usa expresiones como «se observa», «tiende a», "
        "«sugiere», «conviene vigilar».\n"
        "- Las tarjetas NO confirman sanciones: indica solo el riesgo, nunca una baja segura.\n"
        "- No menciones xG si ese dato no aparece en el informe.\n"
        "- Sé específico con los jugadores: cuando hables de marcajes o cambios, nombra a los "
        "jugadores concretos que aparecen en el informe, no digas «un delantero» o «alguien».\n"
        "- Formato: títulos con «## » y viñetas con «- ». No uses negritas ni cursivas."
    )


class AiUnavailableError(RuntimeError):
    """El servicio de IA (Ollama) no responde."""


class AiError(RuntimeError):
    """El servicio de IA respondió con un error."""


# Caché del plan generado. La clave es el contenido exacto del informe ya
# calculado: si los datos cambian, el informe cambia y el plan se regenera solo.
PLAN_CACHE_TTL = int(os.environ.get("AI_PLAN_CACHE_TTL", str(6 * 3600)))
_PLAN_CACHE_SIZE = 32
_plan_cache: dict[str, tuple[dict, float]] = {}
_plan_lock = threading.Lock()


def _digest(system: str, user: str) -> str:
    raw = f"{OLLAMA_MODEL}\x00{system}\x00{user}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _cache_get(key: str) -> dict | None:
    with _plan_lock:
        hit = _plan_cache.get(key)
        if hit is None or time.monotonic() - hit[1] >= PLAN_CACHE_TTL:
            return None
        return hit[0]


def _cache_set(key: str, value: dict) -> None:
    with _plan_lock:
        _plan_cache[key] = (value, time.monotonic())
        while len(_plan_cache) > _PLAN_CACHE_SIZE:
            _plan_cache.pop(next(iter(_plan_cache)))


def _num(value: object, digits: int = 1, suffix: str = "") -> str:
    if value is None:
        return "n/d"
    try:
        return f"{float(value):.{digits}f}{suffix}"
    except (TypeError, ValueError):
        return str(value)


def status() -> dict:
    """Estado del servicio de IA local y modelos instalados."""
    try:
        response = requests.get(f"{OLLAMA_HOST}/api/tags", timeout=5)
        response.raise_for_status()
        models = [item.get("name", "") for item in response.json().get("models", [])]
        available = True
    except Exception:  # noqa: BLE001 - cualquier fallo significa "no disponible"
        models = []
        available = False
    return {
        "available": available,
        "host": OLLAMA_HOST,
        "model": OLLAMA_MODEL,
        "model_installed": OLLAMA_MODEL in models,
        "models": models,
    }


def _zones(zones: dict) -> str:
    return (
        f"{i18n.pick('izquierda', 'left')} {_num(zones.get('left'), 0, '%')}, "
        f"{i18n.pick('centro', 'centre')} {_num(zones.get('center'), 0, '%')}, "
        f"{i18n.pick('derecha', 'right')} {_num(zones.get('right'), 0, '%')}"
    )


def _lineup_summary(lineup: dict) -> str:
    starters = lineup.get("starters") or []
    parts = []
    for index, player in enumerate(starters, start=1):
        shirt = f"{player['shirt']} " if player.get("shirt") else ""
        parts.append(f"{index}. {shirt}{player.get('name', '')}".strip())
    return "; ".join(parts) if parts else i18n.pick("no disponible", "not available")


def _momentum_line(profile: dict, team_name: str) -> str | None:
    """Línea con el momentum medio por tramos (positivo = domina este equipo)."""
    momentum = profile.get("momentum") or {}
    if not momentum.get("matches"):
        return None
    by_phase = momentum.get("by_phase") or {}
    phase_text = ", ".join(f"{key}′ {_num(value, 2)}" for key, value in by_phase.items())
    name = team_name or i18n.pick("este equipo", "this team")
    return (
        i18n.pick(
            f"- Momentum medio por tramos (positivo = domina {name}, muestra "
            f"{momentum.get('matches')} partidos): {phase_text}. Tramo más fuerte "
            f"{momentum.get('strongest_phase')}′ y más débil {momentum.get('weakest_phase')}′; "
            f"arranque 0-15′ {_num(momentum.get('first_15'), 2)}, cierre 76-90′ "
            f"{_num(momentum.get('last_15'), 2)}.",
            f"- Average momentum by phase (positive = {name} dominates, sample of "
            f"{momentum.get('matches')} matches): {phase_text}. Strongest phase "
            f"{momentum.get('strongest_phase')}′ and weakest {momentum.get('weakest_phase')}′; "
            f"opening 0-15′ {_num(momentum.get('first_15'), 2)}, closing 76-90′ "
            f"{_num(momentum.get('last_15'), 2)}.",
        )
    )


def _threat_lines(probable: dict) -> list[str]:
    """Amenazas ofensivas individuales (jugadores más peligrosos del rival)."""
    role = i18n.pick("jugador", "player")
    centre = i18n.pick("centro", "centre")
    return [
        i18n.pick(
            f"{item.get('name')} ({item.get('role') or role}, carril "
            f"{item.get('flank') or centre}): amenaza {_num(item.get('threat_score'), 0)}/100, "
            f"valoración reciente {_num(item.get('recent_rating'), 2)}, tendencia "
            f"{item.get('rating_trend') or 'n/d'}, goles/90 {_num(item.get('goals_per90'), 2)}, "
            f"asistencias/90 {_num(item.get('assists_per90'), 2)}, xA/90 "
            f"{_num(item.get('xa_per90'), 2)}, ocasiones creadas/90 "
            f"{_num(item.get('chances_created_per90'), 2)}",
            f"{item.get('name')} ({item.get('role') or role}, lane "
            f"{item.get('flank') or centre}): threat {_num(item.get('threat_score'), 0)}/100, "
            f"recent rating {_num(item.get('recent_rating'), 2)}, trend "
            f"{item.get('rating_trend') or 'n/d'}, goals/90 {_num(item.get('goals_per90'), 2)}, "
            f"assists/90 {_num(item.get('assists_per90'), 2)}, xA/90 "
            f"{_num(item.get('xa_per90'), 2)}, chances created/90 "
            f"{_num(item.get('chances_created_per90'), 2)}",
        )
        for item in probable.get("threats") or []
    ]


def _form_lines(probable: dict) -> list[str]:
    """Avisos de forma del propio equipo: subida, bajada y regresos."""
    watch = probable.get("form_watch") or {}
    lines = []
    rising = watch.get("rising") or []
    if rising:
        lines.append(
            i18n.pick("En buen momento (valoración reciente): ", "In good form (recent rating): ")
            + "; ".join(
                f"{p.get('name')} ({p.get('role')}, {_num(p.get('recent_rating'), 2)})"
                for p in rising
            )
        )
    falling = watch.get("falling") or []
    if falling:
        lines.append(
            i18n.pick("En baja forma (valoración reciente): ", "Out of form (recent rating): ")
            + "; ".join(
                f"{p.get('name')} ({p.get('role')}, {_num(p.get('recent_rating'), 2)})"
                for p in falling
            )
        )
    returning = watch.get("returning") or []
    if returning:
        lines.append(
            i18n.pick("Vuelven de lesión/sanción: ", "Returning from injury/suspension: ")
            + "; ".join(
                i18n.pick(
                    f"{p.get('name')} ({p.get('role')}, de {p.get('returning_from')}, "
                    f"{int(p.get('minutes_last3') or 0)} min en los últimos 3)",
                    f"{p.get('name')} ({p.get('role')}, from {p.get('returning_from')}, "
                    f"{int(p.get('minutes_last3') or 0)} min in the last 3)",
                )
                for p in returning
            )
        )
    return lines


def _marking_block(preparation: dict) -> str:
    """Emparejamientos jugador a jugador calculados (rival a marcar -> nuestro marcador)."""
    plan = preparation.get("marking_plan") or []
    if not plan:
        return i18n.pick(
            "- No hay emparejamientos de marcaje calculados (faltan datos de amenazas o del XI propio).",
            "- No marking match-ups were calculated (threat or own XI data missing).",
        )
    lines = []
    for item in plan:
        same = (
            i18n.pick("mismo carril", "same lane")
            if item.get("same_flank")
            else i18n.pick("carril distinto: reajustar la banda", "different lane: adjust the flank")
        )
        lines.append(
            i18n.pick(
                f"- {item.get('threat')} ({item.get('threat_role')}, carril "
                f"{item.get('threat_flank')}, amenaza {_num(item.get('threat_score'), 0)}/100) "
                f"-> marcador propuesto: {item.get('marker')} ({item.get('marker_role')}, carril "
                f"{item.get('marker_flank')}, índice defensivo "
                f"{_num(item.get('marker_defensive_index'), 1)}, {same}).",
                f"- {item.get('threat')} ({item.get('threat_role')}, lane "
                f"{item.get('threat_flank')}, threat {_num(item.get('threat_score'), 0)}/100) "
                f"-> proposed marker: {item.get('marker')} ({item.get('marker_role')}, lane "
                f"{item.get('marker_flank')}, defensive index "
                f"{_num(item.get('marker_defensive_index'), 1)}, {same}).",
            )
        )
    return "\n".join(lines)


def _team_block(probable: dict, profile: dict, label: str, rival_name: str) -> str:
    metrics = profile.get("metrics") or {}
    formations = profile.get("formations") or []
    formation_text = ", ".join(
        f"{item['formation']} ({item['share']}%)" for item in formations
    ) or probable.get("formation") or "n/d"

    players = probable.get("players") or []
    overloaded = [
        i18n.pick(
            f"{player['name']} ({int(player.get('minutes_last3') or 0)} min en los últimos 3)",
            f"{player['name']} ({int(player.get('minutes_last3') or 0)} min in the last 3)",
        )
        for player in players
        if player.get("rest_advice") == "consider_less_minutes"
    ]
    booked = [
        i18n.pick(
            f"{player['name']} ({int(player.get('yellow_cards') or 0)} amarillas)",
            f"{player['name']} ({int(player.get('yellow_cards') or 0)} yellows)",
        )
        for player in players
        if (player.get("yellow_cards") or 0) >= 4
    ]
    alerts = probable.get("availability_alerts") or []
    alert_lines = []
    for alert in alerts:
        state = (
            i18n.pick("baja confirmada", "confirmed absence")
            if alert.get("confirmed_unavailable")
            else i18n.pick("disponibilidad por confirmar", "availability to be confirmed")
        )
        retorno = (
            i18n.pick(
                f", regreso previsto {alert['expected_return']}",
                f", expected return {alert['expected_return']}",
            )
            if alert.get("expected_return")
            else ""
        )
        alert_lines.append(f"{alert.get('name')}: {alert.get('reason') or state}{retorno}")

    insights = profile.get("insights") or []
    insight_lines = [
        i18n.pick(
            f"[{item['kind']}] {item['title']}: {item['text']} (confianza {item['confidence']})",
            f"[{item['kind']}] {item['title']}: {item['text']} (confidence {item['confidence']})",
        )
        for item in insights
    ]

    lines = [
        f"### {label}: {probable.get('team', {}).get('name', profile.get('team', {}).get('name', ''))}",
        i18n.pick(
            f"- Muestra: {profile.get('sample', {}).get('analyzed', 0)} partidos con datos.",
            f"- Sample: {profile.get('sample', {}).get('analyzed', 0)} matches with data.",
        ),
        i18n.pick(
            f"- Formaciones habituales: {formation_text}.",
            f"- Usual formations: {formation_text}.",
        ),
        i18n.pick(
            f"- Entrenador(es) observados: {', '.join(profile.get('coaches') or []) or 'n/d'}.",
            f"- Observed coach(es): {', '.join(profile.get('coaches') or []) or 'n/d'}.",
        ),
        i18n.pick(
            f"- XI probable (estimado por minutos y titularidades): {_lineup_summary(probable.get('lineup') or {})}.",
            f"- Probable XI (estimated from minutes and starts): {_lineup_summary(probable.get('lineup') or {})}.",
        ),
        i18n.pick(
            "- Estilo (promedios por partido): posesión "
            f"{_num(metrics.get('possession'), 0, '%')}, precisión de pase "
            f"{_num(metrics.get('pass_accuracy'), 0, '%')}, balones largos "
            f"{_num(metrics.get('long_balls'))}, centros {_num(metrics.get('crosses'))}.",
            "- Style (per-match averages): possession "
            f"{_num(metrics.get('possession'), 0, '%')}, pass accuracy "
            f"{_num(metrics.get('pass_accuracy'), 0, '%')}, long balls "
            f"{_num(metrics.get('long_balls'))}, crosses {_num(metrics.get('crosses'))}.",
        ),
        i18n.pick(
            "- Ataque: goles a favor "
            f"{_num(metrics.get('goals_for'))}, tiros {_num(metrics.get('shots_for'))}, "
            f"xG a favor {_num(metrics.get('xg_for'), 2)}, ocasiones claras "
            f"{_num(metrics.get('big_chances'))}, toques en área {_num(metrics.get('box_touches'))}.",
            "- Attack: goals for "
            f"{_num(metrics.get('goals_for'))}, shots {_num(metrics.get('shots_for'))}, "
            f"xG for {_num(metrics.get('xg_for'), 2)}, big chances "
            f"{_num(metrics.get('big_chances'))}, box touches {_num(metrics.get('box_touches'))}.",
        ),
        i18n.pick(
            "- Defensa: goles en contra "
            f"{_num(metrics.get('goals_against'))}, tiros concedidos "
            f"{_num(metrics.get('shots_against'))}, xG concedido {_num(metrics.get('xg_against'), 2)}, "
            f"entradas {_num(metrics.get('tackles'))}, intercepciones "
            f"{_num(metrics.get('interceptions'))}, despejes {_num(metrics.get('clearances'))}.",
            "- Defence: goals against "
            f"{_num(metrics.get('goals_against'))}, shots conceded "
            f"{_num(metrics.get('shots_against'))}, xG conceded {_num(metrics.get('xg_against'), 2)}, "
            f"tackles {_num(metrics.get('tackles'))}, interceptions "
            f"{_num(metrics.get('interceptions'))}, clearances {_num(metrics.get('clearances'))}.",
        ),
        i18n.pick(
            "- Disciplina: faltas "
            f"{_num(metrics.get('fouls'))}, amarillas {_num(metrics.get('yellow_cards'))}, "
            f"rojas {_num(metrics.get('red_cards'))}, fueras de juego "
            f"{_num(metrics.get('offsides'))}, córners {_num(metrics.get('corners'))}, "
            f"xG a balón parado {_num(metrics.get('xg_set_play'), 2)}.",
            "- Discipline: fouls "
            f"{_num(metrics.get('fouls'))}, yellows {_num(metrics.get('yellow_cards'))}, "
            f"reds {_num(metrics.get('red_cards'))}, offsides "
            f"{_num(metrics.get('offsides'))}, corners {_num(metrics.get('corners'))}, "
            f"set-piece xG {_num(metrics.get('xg_set_play'), 2)}.",
        ),
        i18n.pick(
            f"- Su ataque se reparte: {_zones(profile.get('attack_zones') or {})}.",
            f"- Their attack is distributed: {_zones(profile.get('attack_zones') or {})}.",
        ),
        i18n.pick(
            f"- Los rivales le atacan por: {_zones(profile.get('opponent_attack_zones') or {})}.",
            f"- Opponents attack them down: {_zones(profile.get('opponent_attack_zones') or {})}.",
        ),
    ]
    team_name = probable.get("team", {}).get("name", profile.get("team", {}).get("name", ""))
    momentum_line = _momentum_line(profile, team_name)
    if momentum_line:
        lines.append(momentum_line)
    threat_lines = _threat_lines(probable)
    if threat_lines:
        lines.append(
            i18n.pick(
                "- Amenazas individuales (jugadores más peligrosos según amenaza ofensiva):",
                "- Individual threats (most dangerous players by attacking threat):",
            )
        )
        lines.extend(f"  * {item}" for item in threat_lines)
    form_lines = _form_lines(probable)
    if form_lines:
        lines.append(i18n.pick("- Estado de forma:", "- Form status:"))
        lines.extend(f"  * {item}" for item in form_lines)
    if insight_lines:
        lines.append(
            i18n.pick(
                "- Patrones observados en sus partidos:",
                "- Patterns observed in their matches:",
            )
        )
        lines.extend(f"  * {item}" for item in insight_lines)
    if alert_lines:
        lines.append(
            i18n.pick("- Avisos de disponibilidad: ", "- Availability alerts: ")
            + "; ".join(alert_lines)
            + "."
        )
    if overloaded:
        lines.append(
            i18n.pick(
                "- Jugadores con mucha carga reciente: ",
                "- Players with heavy recent load: ",
            )
            + "; ".join(overloaded)
            + "."
        )
    if booked:
        lines.append(
            i18n.pick(
                "- Riesgo disciplinario (4+ amarillas): ",
                "- Disciplinary risk (4+ yellows): ",
            )
            + "; ".join(booked)
            + "."
        )
    lines.append(
        i18n.pick("- Nota metodológica: ", "- Methodological note: ")
        + f"{probable.get('method_note', '')}"
    )
    return "\n".join(lines)


def build_prompt(preparation: dict) -> tuple[str, str]:
    next_match = preparation["next_match"]
    own = preparation["team"]
    rival = preparation["opponent"]
    own_name = own.get("team", {}).get("name", "")
    rival_name = rival.get("team", {}).get("name", "")
    own_block = _team_block(
        own, preparation["team_profile"], i18n.pick("NUESTRO EQUIPO", "OUR TEAM"), rival_name
    )
    rival_block = _team_block(
        rival, preparation["opponent_profile"], i18n.pick("RIVAL", "OPPONENT"), rival_name
    )
    marking = _marking_block(preparation)

    if i18n.current_lang() == "en":
        venue = "at home" if next_match.get("venue") == "home" else "away"
        kickoff = next_match.get("utc_time") or next_match.get("date") or "date to be confirmed"
        request = (
            f"Prepare the match plan for {own_name} against {rival_name} "
            f"({venue}, {kickoff}).\n\n"
            f"Write the report with EXACTLY these sections and in this order, "
            f"with headings starting with «## » and bullets starting with «- »:\n\n"
            f"## Reading the opponent\n"
            f"Strengths and weaknesses of the opponent, backed by their data and form.\n"
            f"## Trend and momentum\n"
            f"Interpret the momentum by phase of the opponent and of our own team (sections "
            f"«Average momentum by phase»): when they press high, when they grow, when they "
            f"suffer. Turn each trend into a decision on when to press and when to drop off.\n"
            f"## How to attack them\n"
            f"Concrete attacking ideas, stating the lane (left/centre/right) "
            f"based on where they concede danger and their defensive behaviour.\n"
            f"## How to defend them and marking\n"
            f"How to stop their threats. Use the MARKING PLAN from the report to assign "
            f"concrete player-to-player match-ups: name the opposing player (the most "
            f"dangerous) and our designated player to mark him, and explain the lane "
            f"reasoning. Be very specific and leave no threat without an assigned marker.\n"
            f"## XI and substitutions\n"
            f"Validate or adjust the proposed XI. Decide substitutions and rotations using "
            f"the form (rising or falling players), returns from injury or suspension, "
            f"recent load and availability, stating who comes in for whom.\n"
            f"## Set pieces\n"
            f"Attacking threat and set-piece defence, if there is data.\n"
            f"## Management and risk\n"
            f"Rotations due to minutes load and disciplinary risk from cards.\n"
            f"## Keys and warnings\n"
            f"3 to 5 keys for the match and warnings about unreliable data.\n\n"
            f"Be concise: each section, 2 to 5 bullets. Do not repeat the raw data; "
            f"interpret it and turn it into decisions with proper names.\n\n"
            f"DATA REPORT (calculated deterministically):\n"
            f"{own_block}\n\n"
            f"{rival_block}\n\n"
            f"### MARKING PLAN (calculated player-to-player match-ups)\n"
            f"{marking}\n"
        )
        return _system_prompt(), request

    venue = "como local" if next_match.get("venue") == "home" else "como visitante"
    kickoff = next_match.get("utc_time") or next_match.get("date") or "fecha por confirmar"
    request = (
        f"Prepara el plan de partido para {own_name} contra {rival_name} "
        f"({venue}, {kickoff}).\n\n"
        f"Redacta el informe con EXACTAMENTE estas secciones y en este orden, "
        f"con títulos que empiecen por «## » y viñetas que empiecen por «- »:\n\n"
        f"## Lectura del rival\n"
        f"Fortalezas y debilidades del rival, apoyadas en sus datos y en su estado de forma.\n"
        f"## Tendencia y momentum\n"
        f"Interpreta el momentum por tramos del rival y del propio equipo (secciones "
        f"«Momentum medio por tramos»): cuándo presionan alto, cuándo crecen, cuándo sufren. "
        f"Traduce cada tendencia en una decisión de cuándo presionar y cuándo replegar.\n"
        f"## Cómo atacarles\n"
        f"Ideas concretas de ataque, indicando el carril (izquierda/centro/derecha) "
        f"según por dónde le generan peligro y su comportamiento defensivo.\n"
        f"## Cómo defenderles y marcajes\n"
        f"Cómo frenar sus amenazas. Usa el PLAN DE MARCAJES del informe para asignar "
        f"marcajes concretos jugador a jugador: nombra al jugador rival (el más peligroso) "
        f"y a nuestro jugador designado para marcarlo, y explica el porqué del carril. "
        f"Sé muy específico y no dejes amenazas sin marcador asignado.\n"
        f"## Once y cambios\n"
        f"Valida o ajusta el XI propuesto. Decide cambios y rotaciones usando el estado de "
        f"forma (jugadores en subida o bajada), los regresos de lesión o sanción, la carga "
        f"reciente y la disponibilidad, indicando a quién entra por quién.\n"
        f"## Balón parado\n"
        f"Amenaza ofensiva y defensa a balón parado, si hay datos.\n"
        f"## Gestión y riesgo\n"
        f"Rotaciones por carga de minutos y riesgo disciplinario por tarjetas.\n"
        f"## Claves y advertencias\n"
        f"De 3 a 5 claves para el partido y advertencias sobre datos poco fiables.\n\n"
        f"Sé conciso: cada sección, de 2 a 5 viñetas. No repitas los datos en bruto; "
        f"interprétalos y conviértelos en decisiones con nombres propios.\n\n"
        f"INFORME DE DATOS (calculado de forma determinista):\n"
        f"{own_block}\n\n"
        f"{rival_block}\n\n"
        f"### PLAN DE MARCAJES (emparejamientos calculados jugador a jugador)\n"
        f"{marking}\n"
    )
    return _system_prompt(), request


def _chat_payload(system: str, user: str, stream: bool) -> dict:
    return {
        "model": OLLAMA_MODEL,
        "stream": stream,
        "think": False,
        "keep_alive": "10m",
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "options": {"temperature": 0.3, "num_ctx": 8192, "num_predict": 2200},
    }


def _post_chat(system: str, user: str, *, stream: bool):
    """Envía la conversación a Ollama y devuelve la respuesta (con errores claros)."""
    try:
        response = requests.post(
            f"{OLLAMA_HOST}/api/chat",
            json=_chat_payload(system, user, stream),
            timeout=(15, OLLAMA_TIMEOUT),
            stream=stream,
        )
    except requests.exceptions.RequestException as error:
        raise AiUnavailableError(
            i18n.pick(
                f"No se pudo conectar con Ollama en {OLLAMA_HOST}. "
                "Comprueba que el servicio de IA local está en marcha.",
                f"Could not connect to Ollama at {OLLAMA_HOST}. "
                "Check that the local AI service is running.",
            )
        ) from error
    if response.status_code == 404:
        raise AiError(
            i18n.pick(
                f"El modelo «{OLLAMA_MODEL}» no está instalado en Ollama. "
                f"Instálalo con: ollama pull {OLLAMA_MODEL}",
                f"The model «{OLLAMA_MODEL}» is not installed in Ollama. "
                f"Install it with: ollama pull {OLLAMA_MODEL}",
            )
        )
    if not response.ok:
        raise AiError(
            i18n.pick(
                f"Ollama devolvió un error {response.status_code}.",
                f"Ollama returned an error {response.status_code}.",
            )
        )
    return response


def generate_match_plan(preparation: dict, *, force: bool = False) -> dict:
    """Redacta el plan de partido con el modelo local. No calcula métricas."""
    system, user = build_prompt(preparation)
    key = _digest(system, user)
    if not force:
        cached = _cache_get(key)
        if cached is not None:
            return {**cached, "cached": True, "elapsed_ms": 0}
    started = time.perf_counter()
    response = _post_chat(system, user, stream=False)
    plan = (response.json().get("message", {}) or {}).get("content", "").strip()
    if not plan:
        raise AiError(
            i18n.pick(
                "El modelo no devolvió ningún texto. Inténtalo de nuevo.",
                "The model returned no text. Please try again.",
            )
        )
    generated_at = datetime.now(timezone.utc).isoformat()
    _cache_set(key, {"plan": plan, "model": OLLAMA_MODEL, "generated_at": generated_at})
    return {
        "plan": plan,
        "model": OLLAMA_MODEL,
        "generated_at": generated_at,
        "elapsed_ms": int((time.perf_counter() - started) * 1000),
        "cached": False,
    }


def _sse(event: str, data: dict) -> str:
    """Un evento Server-Sent Events (evento + datos JSON)."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def stream_match_plan(preparation: dict, *, force: bool = False):
    """Genera el plan y lo emite por trozos (SSE) para mostrarlo en vivo.

    Es un generador: los errores que solo pueden ocurrir ya en marcha se emiten
    como evento «error» (la cabecera HTTP ya se envió al empezar el streaming).
    """
    system, user = build_prompt(preparation)
    key = _digest(system, user)

    if not force:
        cached = _cache_get(key)
        if cached is not None:
            yield _sse("meta", {"model": OLLAMA_MODEL, "cached": True})
            yield _sse("delta", {"text": cached["plan"]})
            yield _sse("done", {"elapsed_ms": 0, "model": OLLAMA_MODEL, "cached": True})
            return

    started = time.perf_counter()
    yield _sse("meta", {"model": OLLAMA_MODEL, "cached": False})
    try:
        response = _post_chat(system, user, stream=True)
    except (AiUnavailableError, AiError) as error:
        yield _sse("error", {"detail": str(error)})
        return

    pieces: list[str] = []
    try:
        for line in response.iter_lines(decode_unicode=True):
            if not line:
                continue
            try:
                chunk = json.loads(line)
            except ValueError:
                continue
            text = (chunk.get("message") or {}).get("content") or ""
            if text:
                pieces.append(text)
                yield _sse("delta", {"text": text})
            if chunk.get("done"):
                break
    except requests.exceptions.RequestException:
        yield _sse(
            "error",
            {
                "detail": i18n.pick(
                    "Se interrumpió la conexión con Ollama.",
                    "The connection to Ollama was interrupted.",
                )
            },
        )
        return

    plan = "".join(pieces).strip()
    if not plan:
        yield _sse(
            "error",
            {
                "detail": i18n.pick(
                    "El modelo no devolvió ningún texto. Inténtalo de nuevo.",
                    "The model returned no text. Please try again.",
                )
            },
        )
        return
    _cache_set(
        key,
        {"plan": plan, "model": OLLAMA_MODEL, "generated_at": datetime.now(timezone.utc).isoformat()},
    )
    yield _sse(
        "done",
        {
            "elapsed_ms": int((time.perf_counter() - started) * 1000),
            "model": OLLAMA_MODEL,
            "cached": False,
        },
    )
