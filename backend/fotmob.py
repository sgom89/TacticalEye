"""Fuente de datos de la temporada actual vía FotMob.

FotMob no ofrece una API pública estable: cada página lleva sus datos
incrustados en el JSON de `<script id="__NEXT_DATA__">`.  Este módulo descarga
ese HTML con `requests` (sin navegador) y extrae lo que necesitamos:

    * clasificación de la liga            (página de liga)
    * calendario con marcadores           (página de liga)
    * ficha completa de un partido        (página de partido): mapa de tiros con
      xG, estadísticas de equipo (posesión, pases, precisión de pase…),
      estadísticas por jugador, zonas de ataque y highlights (vídeo de YouTube).

Es la pieza que faltaba: StatsBomb da eventos con coordenadas pero solo de
temporadas pasadas; FotMob da la temporada en curso con detalle a nivel de
partido.
"""

from __future__ import annotations

import base64
import calendar
import hashlib
import json
import os
import re
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from functools import wraps
from pathlib import Path
from urllib.parse import urlsplit

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from . import i18n

# Las 5 grandes ligas (mismo slug que FBref -> id de FotMob + nombre a mostrar).
LEAGUES: dict[str, dict] = {
    "ENG-Premier League": {"id": 47, "name": "Premier League"},
    "ESP-La Liga": {"id": 87, "name": "LaLiga"},
    "GER-Bundesliga": {"id": 54, "name": "Bundesliga"},
    "ITA-Serie A": {"id": 55, "name": "Serie A"},
    "FRA-Ligue 1": {"id": 53, "name": "Ligue 1"},
}

# Temporadas consultables (formato de FotMob). La primera es la actual.
SEASONS: list[str] = ["2026/2027", "2025/2026", "2024/2025", "2023/2024"]

_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)

_session = requests.Session()
_session.headers.update({"User-Agent": _UA, "Accept-Language": "en-US,en;q=0.9"})
# FotMob no es una API oficial: reintenta ante 429/5xx y fallos de red transitorios.
_retry = Retry(
    total=3,
    connect=3,
    read=3,
    backoff_factor=0.8,
    status_forcelist=(429, 500, 502, 503, 504),
    allowed_methods=frozenset({"GET"}),
    raise_on_status=False,
)
_session.mount("https://", HTTPAdapter(max_retries=_retry, pool_maxsize=16))
_session.mount("http://", HTTPAdapter(max_retries=_retry, pool_maxsize=16))

# Tiempo de vida de la caché en memoria (segundos). La temporada en curso cambia
# (marcadores, clasificación), así que no puede cachearse indefinidamente.
CACHE_TTL = int(os.environ.get("FOTMOB_CACHE_TTL", "900"))

# Respaldo en disco de la caché: un reinicio del backend no obliga a volver a
# descargar todo. Se desactiva con FOTMOB_CACHE=0 y la carpeta se cambia con
# FOTMOB_CACHE_DIR.
_CACHE_ROOT = Path(os.environ.get("FOTMOB_CACHE_DIR", Path(__file__).resolve().parent / ".cache"))
_CACHE_DISABLED = os.environ.get("FOTMOB_CACHE", "1").lower() in {"0", "false", "no", "off"}


class FotMobError(RuntimeError):
    """FotMob no respondió o cambió el formato de sus páginas (scraping no oficial)."""


def _ttl_cache(maxsize: int, ttl: int = CACHE_TTL, persist: bool = False):
    """Caché LRU con caducidad por tiempo (segundos), segura entre hilos.

    Con `persist=True` cada resultado se guarda además en disco (JSON), de modo que
    un reinicio del backend reutiliza lo ya descargado. Si el refresco falla, se
    devuelve el último valor conocido —aunque haya caducado— en vez de un error:
    FotMob no es una fuente oficial y preferimos datos algo antiguos a un 503.
    """

    def decorator(func):
        lock = threading.Lock()
        store: dict = {}
        namespace = func.__name__

        def path_for(args: tuple) -> Path:
            key = hashlib.sha1(repr(args).encode("utf-8")).hexdigest()
            return _CACHE_ROOT / namespace / f"{key}.json"

        def read_disk(args: tuple):
            """(valor, fresco) leído de disco; (None, False) si falta o está corrupto."""
            if not (persist and not _CACHE_DISABLED):
                return None, False
            try:
                payload = json.loads(path_for(args).read_text(encoding="utf-8"))
                fresh = time.time() - float(payload["saved_at"]) < ttl
                return payload["value"], fresh
            except (OSError, ValueError, KeyError, TypeError):
                return None, False

        def write_disk(args: tuple, value) -> None:
            if not (persist and not _CACHE_DISABLED):
                return
            path = path_for(args)
            try:
                path.parent.mkdir(parents=True, exist_ok=True)
                tmp = path.with_suffix(".tmp")
                tmp.write_text(
                    json.dumps({"saved_at": time.time(), "value": value}),
                    encoding="utf-8",
                )
                tmp.replace(path)
            except (OSError, TypeError, ValueError):
                pass

        @wraps(func)
        def wrapper(*args):
            now = time.monotonic()
            with lock:
                hit = store.get(args)
                if hit is not None and now - hit[1] < ttl:
                    return hit[0]
            previous, fresh = read_disk(args)
            if previous is not None and fresh:
                with lock:
                    store[args] = (previous, now)
                return previous
            try:
                value = func(*args)
            except (FotMobError, requests.RequestException):
                # Degradación elegante: servimos el último dato conocido si existe.
                if previous is not None:
                    return previous
                with lock:
                    stale = store.get(args)
                if stale is not None:
                    return stale[0]
                raise
            with lock:
                store[args] = (value, now)
                while len(store) > maxsize:
                    store.pop(next(iter(store)))
            write_disk(args, value)
            return value

        return wrapper

    return decorator


_NEXT_DATA = re.compile(
    r'<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S
)

# Los mapas de calor vienen como SVG: cada muestra es un <circle cx cy>.
_HEAT_POINT = re.compile(r'cx="([\d.]+)"\s+cy="([\d.]+)"')
# Dimensiones del campo en las coordenadas del heatmap de FotMob.
_HEAT_W, _HEAT_H = 105.0, 68.0


def _label(season: str, name: str) -> str:
    """('2026/2027', 'LaLiga') -> 'LaLiga · 2026/27'."""
    start, end = season.split("/")
    return f"{name} · {start}/{end[2:]}"


def _next_data(url: str) -> dict:
    """Descarga una página de FotMob y devuelve `pageProps` del JSON incrustado."""
    try:
        res = _session.get(url, timeout=40)
        res.raise_for_status()
    except requests.RequestException as error:
        raise FotMobError(
            i18n.pick(
                f"FotMob no respondió correctamente ({url}). "
                "Puede ser un fallo temporal; inténtalo de nuevo en unos minutos.",
                f"FotMob did not respond correctly ({url}). "
                "It may be a temporary failure; please try again in a few minutes.",
            )
        ) from error
    match = _NEXT_DATA.search(res.text)
    if not match:
        raise FotMobError(
            i18n.pick(
                "FotMob cambió el formato de sus páginas y no se pudieron extraer los datos.",
                "FotMob changed the format of its pages and the data could not be extracted.",
            )
        )
    try:
        return json.loads(match.group(1))["props"]["pageProps"]
    except (KeyError, ValueError) as error:
        raise FotMobError(
            i18n.pick(
                "FotMob devolvió datos con un formato inesperado.",
                "FotMob returned data in an unexpected format.",
            )
        ) from error


@_ttl_cache(maxsize=64, persist=True)
def _league_page(league: str, season: str) -> dict:
    info = LEAGUES[league]
    slug = info["name"].lower().replace(" ", "-")
    url = (
        f"https://www.fotmob.com/leagues/{info['id']}/overview/{slug}"
        f"?season={season.replace('/', '%2F')}"
    )
    return _next_data(url)


@_ttl_cache(maxsize=256, persist=True)
def _match_page(match_id: int) -> dict:
    return _next_data(f"https://www.fotmob.com/match/{match_id}")


@_ttl_cache(maxsize=128, persist=True)
def _team_page(team_id: int) -> dict:
    page = _next_data(f"https://www.fotmob.com/teams/{team_id}/overview")
    return (page.get("fallback") or {}).get(f"team-{team_id}") or {}


@_ttl_cache(maxsize=64)
def _season_stat_table(league: str, season: str, stat: str) -> dict[int, dict]:
    """Estadísticas gratuitas de liga de FotMob para la temporada seleccionada."""
    team_rows = table(league, season)["teams"]
    if not team_rows:
        return {}
    try:
        team_page = _team_page(int(team_rows[0]["team_id"]))
        league_id = LEAGUES[league]["id"]
        tournament = next(
            (
                item
                for item in (team_page.get("stats") or {}).get("tournamentSeasons", [])
                if str(item.get("parentLeagueId")) == str(league_id)
                and item.get("season") == season
            ),
            None,
        )
        if not tournament:
            return {}
        url = (
            f"https://data.fotmob.com/stats/{league_id}/season/"
            f"{tournament['tournamentId']}/{stat}.json"
        )
        response = _session.get(url, timeout=30)
        response.raise_for_status()
        top_lists = response.json().get("TopLists") or []
        stat_rows = top_lists[0].get("StatList") or [] if top_lists else []
        return {
            int(row["ParticiantId"]): row
            for row in stat_rows
            if row.get("ParticiantId") is not None
        }
    except (KeyError, TypeError, ValueError, requests.RequestException):
        return {}


def _date_value(value: str | None) -> date | None:
    if not value:
        return None
    match = re.search(r"\d{4}-\d{2}-\d{2}", str(value))
    if match:
        try:
            return date.fromisoformat(match.group(0))
        except ValueError:
            return None
    month_match = re.search(
        r"(early|mid|late)?\s*"
        r"(January|February|March|April|May|June|July|August|September|October|November|December)"
        r"\s+(\d{4})",
        str(value),
        re.IGNORECASE,
    )
    if not month_match:
        return None
    months = {
        name.lower(): index
        for index, name in enumerate(
            (
                "",
                "January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December",
            )
        )
        if index
    }
    period = (month_match.group(1) or "").lower()
    year = int(month_match.group(3))
    month = months[month_match.group(2).lower()]
    day = (
        1 if period == "early"
        else 15 if period == "mid"
        else calendar.monthrange(year, month)[1] if period == "late"
        else 1
    )
    return date(year, month, day)


@_ttl_cache(maxsize=128)
def _all_competition_minutes(team_id: int, season: str) -> dict[int, dict]:
    """Suma los minutos del club en torneos FotMob de la misma temporada."""
    try:
        snapshot = _team_page(team_id)
    except Exception:
        return {}
    tournaments = [
        item
        for item in (snapshot.get("stats") or {}).get("tournamentSeasons", [])
        if item.get("season") == season
    ]
    minutes_by_player: dict[int, dict] = {}
    for tournament in tournaments:
        league_id = tournament.get("parentLeagueId")
        tournament_id = tournament.get("tournamentId")
        if not league_id or not tournament_id:
            continue
        try:
            response = _session.get(
                f"https://data.fotmob.com/stats/{league_id}/season/{tournament_id}/mins_played.json",
                timeout=30,
            )
            response.raise_for_status()
            top_lists = response.json().get("TopLists") or []
            rows = top_lists[0].get("StatList") or [] if top_lists else []
        except (TypeError, requests.RequestException):
            continue
        for row in rows:
            if int(row.get("TeamId") or 0) != team_id or row.get("ParticiantId") is None:
                continue
            player_id = int(row["ParticiantId"])
            aggregate = minutes_by_player.setdefault(
                player_id,
                {"season_minutes": 0, "season_appearances": 0},
            )
            aggregate["season_minutes"] += int(row.get("MinutesPlayed") or row.get("StatValue") or 0)
            aggregate["season_appearances"] += int(row.get("MatchesPlayed") or 0)
    return minutes_by_player


def _team_player_context(
    team_id: int,
    league: str,
    season: str,
    match_date: str,
) -> tuple[dict[int, dict], list[dict]]:
    """Une minutos/tarjetas de liga con bajas publicadas por FotMob."""
    minutes_by_player = _all_competition_minutes(team_id, season)
    if not minutes_by_player:
        minutes_by_player = {
            player_id: {
                "season_minutes": int(row.get("MinutesPlayed") or row.get("StatValue") or 0),
                "season_appearances": int(row.get("MatchesPlayed") or 0),
            }
            for player_id, row in _season_stat_table(league, season, "mins_played").items()
            if int(row.get("TeamId") or 0) == team_id
        }
    yellow_rows = _season_stat_table(league, season, "yellow_card")
    red_rows = _season_stat_table(league, season, "red_card")
    target_date = _date_value(match_date)
    players: dict[int, dict] = {}
    for player_id in set(minutes_by_player) | set(yellow_rows) | set(red_rows):
        minutes = minutes_by_player.get(player_id, {})
        yellow = yellow_rows.get(player_id, {})
        red = red_rows.get(player_id, {})
        if player_id in minutes_by_player or any(
            int(row.get("TeamId") or 0) == team_id for row in (yellow, red)
        ):
            players[player_id] = {
                "season_minutes": minutes.get("season_minutes"),
                "yellow_cards": int(yellow.get("StatValue") or 0),
                "red_cards": int(red.get("StatValue") or 0),
                "season_appearances": int(minutes.get("season_appearances") or 0),
            }

    try:
        snapshot = _team_page(team_id)
    except Exception:
        snapshot = {}
    availability: dict[int, dict] = {}
    squad = (snapshot.get("squad") or {}).get("squad") or []
    for group in squad:
        for player in group.get("members") or []:
            if player.get("id") is None:
                continue
            injured = bool(player.get("injured"))
            injury = player.get("injury") or {}
            availability[int(player["id"])] = {
                "status": "injury_reported" if injured else "available",
                "reason": "lesión" if injured else None,
                "expected_return": injury.get("expectedReturn"),
                "confirmed_unavailable": False,
                "exclude_from_xi": injured,
                "returning_from": None,
            }

    unavailable = (
        ((snapshot.get("overview") or {}).get("lastLineupStats") or {}).get("unavailable")
        or []
    )
    for player in unavailable:
        player_id = player.get("id")
        report = player.get("unavailability") or {}
        if player_id is None or not report.get("type"):
            continue
        kind = report["type"]
        expected_return = report.get("expectedReturnDate") or report.get("expectedReturn")
        return_date = _date_value(str(expected_return)) if expected_return else None
        is_out = bool(target_date and return_date and return_date > target_date)
        returned_by_match = bool(target_date and return_date and return_date <= target_date)
        availability[int(player_id)] = {
            "status": "available" if returned_by_match else f"{kind}_reported",
            "reason": (
                None if returned_by_match else
                "lesión" if kind == "injury" else
                "suspensión" if kind == "suspension" else kind
            ),
            "expected_return": expected_return,
            "confirmed_unavailable": is_out,
            "exclude_from_xi": is_out or (kind == "injury" and not returned_by_match),
            "returning_from": (
                "lesión" if kind == "injury" else
                "suspensión" if kind == "suspension" else kind
            ) if returned_by_match else None,
        }

    alerts = [
        {
            "id": player_id,
            "name": player.get("name") or i18n.pick(f"Jugador {player_id}", f"Player {player_id}"),
            **availability.get(player_id, {}),
        }
        for group in squad
        for player in (group.get("members") or [])
        if (player_id := player.get("id")) in availability
        and availability[player_id]["status"] != "available"
    ]
    context = {
        player_id: {
            **players.get(player_id, {}),
            "availability": availability.get(
                player_id,
                {
                    "status": "unknown",
                    "reason": None,
                    "expected_return": None,
                    "confirmed_unavailable": False,
                    "exclude_from_xi": False,
                    "returning_from": None,
                },
            ),
        }
        for player_id in set(players) | set(availability)
    }
    return context, alerts


def _score(score_str) -> tuple[int | None, int | None]:
    """'3 - 0' -> (3, 0); None si el partido no se ha jugado."""
    nums = re.findall(r"\d+", str(score_str or ""))
    if len(nums) < 2:
        return None, None
    return int(nums[0]), int(nums[1])


def list_competitions() -> list[dict]:
    """Combinaciones liga + temporada disponibles."""
    rows = []
    for league, info in LEAGUES.items():
        for i, season in enumerate(SEASONS):
            rows.append(
                {
                    "league": league,
                    "name": info["name"],
                    "season": season,
                    "label": _label(season, info["name"]),
                    "current": i == 0,
                }
            )
    return rows


def _stats_block(page: dict) -> list[dict]:
    """Busca el bloque de clasificación dentro de la página de liga."""
    for entry in page.get("table") or []:
        table = ((entry.get("data") or {}).get("table") or {}).get("all")
        if table:
            return table
    return []


def table(league: str, season: str) -> dict:
    """Clasificación de la liga (equipo, PJ, G, E, P, GF, GC, DG, puntos)."""
    rows = _stats_block(_league_page(league, season))
    teams = []
    for i, t in enumerate(rows, start=1):
        gf, ga = _score(t.get("scoresStr"))
        teams.append(
            {
                "pos": t.get("idx", i),
                "team": t["name"],
                "team_id": t.get("id"),
                "played": t.get("played", 0),
                "w": t.get("wins", 0),
                "d": t.get("draws", 0),
                "l": t.get("losses", 0),
                "gf": gf or 0,
                "ga": ga or 0,
                "gd": t.get("goalConDiff", 0),
                "pts": t.get("pts", 0),
            }
        )

    name = LEAGUES[league]["name"]

    def avg(key: str) -> float:
        return round(sum(t[key] for t in teams) / len(teams), 1) if teams else 0.0

    averages = {k: avg(k) for k in ("played", "gf", "ga", "gd", "pts", "w", "d", "l")}
    return {
        "league": league,
        "name": name,
        "season": season,
        "label": _label(season, name),
        "teams": teams,
        "averages": averages,
    }


def list_matches(league: str, season: str, team_id: int | None = None) -> list[dict]:
    """Partidos de la temporada (más reciente primero), jugados o pendientes."""
    fixtures = (_league_page(league, season).get("fixtures") or {}).get("allMatches") or []
    out = []
    for m in fixtures:
        home_id, away_id = int(m["home"]["id"]), int(m["away"]["id"])
        if team_id is not None and team_id not in (home_id, away_id):
            continue
        status = m.get("status") or {}
        home_score, away_score = _score(status.get("scoreStr"))
        out.append(
            {
                "match_id": int(m["id"]),
                "date": str(status.get("utcTime", ""))[:10],
                "utc_time": status.get("utcTime"),
                "home": m["home"]["name"],
                "away": m["away"]["name"],
                "home_id": home_id,
                "away_id": away_id,
                "home_score": home_score,
                "away_score": away_score,
                "finished": bool(status.get("finished")),
                "started": bool(status.get("started")),
                "cancelled": bool(status.get("cancelled")),
            }
        )
    out.sort(key=lambda m: (m["date"], m["match_id"]), reverse=True)
    return out


def _to_number(display, raw) -> float | None:
    """Convierte el valor mostrado/estructurado de una stat a número.

    Ejemplos: '565 (92%)' con raw {'value': 565, 'total': 616} -> 565.0
    """
    if isinstance(raw, dict):
        value = raw.get("value")
        if isinstance(value, (int, float)):
            return round(float(value), 2)
    if isinstance(display, (int, float)):
        return round(float(display), 2)
    if isinstance(display, str):
        match = re.match(r"-?\d+(\.\d+)?", display.strip())
        if match:
            return round(float(match.group(0)), 2)
    return None


def _stat_blocks(content: dict) -> list[dict]:
    periods = (content.get("stats") or {}).get("Periods") or {}
    return (periods.get("All") or {}).get("stats") or []


def _team_stats(content: dict) -> list[dict]:
    """Estadísticas comparadas de los dos equipos (posesión, pases, tiros…)."""
    out: list[dict] = []
    seen: set[str] = set()
    for block in _stat_blocks(content):
        group = block.get("title")
        for stat in block.get("stats") or []:
            if stat.get("type") == "title":
                continue
            key = stat.get("key")
            values = stat.get("stats") or []
            if not key or key in seen or len(values) < 2:
                continue
            raw = stat.get("rawStats") or [None, None]
            home = _to_number(values[0], raw[0])
            away = _to_number(values[1], raw[1])
            if home is None or away is None:
                continue
            seen.add(key)
            out.append(
                {
                    "group": group,
                    "title": stat.get("title"),
                    "key": key,
                    "home": home,
                    "away": away,
                    "home_text": str(values[0]),
                    "away_text": str(values[1]),
                }
            )
    return out


def _block(player: dict, key: str) -> dict:
    """Devuelve el diccionario de stats de un bloque (top_stats, attack…)."""
    block = next((b for b in (player.get("stats") or []) if b.get("key") == key), None)
    return (block or {}).get("stats") or {}


def _val(block: dict, label: str, sub: str = "value"):
    return ((block.get(label) or {}).get("stat") or {}).get(sub)


# Bloques por jugador que se exponen como detalle (clave FotMob -> título).
_DETAIL_GROUPS = (("attack", "Ataque"), ("defense", "Defensa"), ("duels", "Duelos"))


def _players(content: dict, heatmaps: dict) -> list[dict]:
    """Estadísticas por jugador: valoración, goles, pases, físico y heatmap."""
    out = []
    for pid, player in (content.get("playerStats") or {}).items():
        top = _block(player, "top_stats")
        if not top:
            continue
        phys = _block(player, "physical_metrics")

        passes = _val(top, "Accurate passes")
        passes_total = _val(top, "Accurate passes", "total")

        details = []
        for key, title in _DETAIL_GROUPS:
            rows = [
                {
                    "label": label,
                    "value": (item.get("stat") or {}).get("value"),
                    "total": (item.get("stat") or {}).get("total"),
                }
                for label, item in _block(player, key).items()
            ]
            if rows:
                details.append({"group": title, "items": rows})

        out.append(
            {
                "id": int(pid),
                "name": player.get("name"),
                "team_id": player.get("teamId"),
                "team": player.get("teamName"),
                "is_gk": bool(player.get("isGoalkeeper")),
                "shirt": player.get("shirtNumber"),
                "rating": _val(top, "FotMob rating"),
                "minutes": _val(top, "Minutes played"),
                "goals": _val(top, "Goals"),
                "assists": _val(top, "Assists"),
                "xa": _val(top, "Expected assists (xA)"),
                "passes": passes,
                "passes_total": passes_total,
                "pass_pct": (
                    round(passes / passes_total * 100)
                    if passes is not None and passes_total
                    else None
                ),
                "chances_created": _val(top, "Chances created"),
                "defensive_actions": _val(top, "Defensive actions"),
                "physical": {
                    "top_speed": _val(phys, "Top speed"),
                    "distance": _val(phys, "Distance covered"),
                    "running": _val(phys, "Running"),
                    "sprinting": _val(phys, "Sprinting"),
                    "sprints": _val(phys, "Number of sprints"),
                },
                "details": details,
                "heatmap": heatmaps.get(str(player.get("optaId")), []),
            }
        )
    out.sort(key=lambda p: (p["rating"] or 0), reverse=True)
    return out


def _shots(content: dict, home_id, away_id, home, away) -> dict:
    """Mapa de tiros: coordenadas (0-100), xG y resultado por tiro.

    Las coordenadas de FotMob van normalizadas a la dirección de ataque
    (x≈100 = muy cerca de la portería contraria), igual para ambos equipos.
    """
    raw = (content.get("shotmap") or {}).get("shots") or []

    out_shots = []
    xg = {"home": 0.0, "away": 0.0}
    goals = {"home": 0, "away": 0}
    for s in raw:
        side = "home" if s.get("teamId") == home_id else "away"
        shot_xg = float(s.get("expectedGoals") or 0.0)
        is_goal = s.get("eventType") == "Goal"
        xg[side] += shot_xg
        if is_goal:
            goals[side] += 1
        out_shots.append(
            {
                "team": side,
                "x": round(float(s.get("x", 0.0)), 1),
                "y": round(float(s.get("y", 0.0)), 1),
                "xg": round(shot_xg, 3),
                "event": s.get("eventType"),
                "situation": s.get("situation"),
                "player": s.get("playerName"),
                "minute": s.get("min"),
                "on_target": bool(s.get("isOnTarget")),
                "blocked": bool(s.get("isBlocked")),
                "inside_box": bool(s.get("isFromInsideBox")),
            }
        )

    def team(info: dict, side: str) -> dict:
        return {
            "id": info.get("id"),
            "name": info.get("name"),
            "goals": goals[side],
            "xg": round(xg[side], 2),
        }

    return {
        "home": team(home, "home"),
        "away": team(away, "away"),
        "shots": out_shots,
    }


def _attendance(value):
    """El aforo puede venir como número o dentro de un objeto."""
    if isinstance(value, dict):
        return value.get("attendance") or value.get("value") or value.get("text")
    return value


# FotMob protege sus endpoints /api/data/* con la cabecera «x-mas»: un token
# firmado (MD5) que caduca, generado por su propia web. Replicamos el algoritmo:
#   firma    = MD5(JSON({url, code, foo, buildTime}) + SECRET).upper()
#   x-mas    = base64(JSON({body, signature}))
_XMAS_SECRET = "b0373f4d0743707732472d658ccc12ff7577eca80b90710e21b9b814883c99ea"
_XMAS_FOO = "production:edf0a35fc44505537e6c0141bc19582a03ffb240"
_XMAS_BUILD_TIME = "1796391363542"


def _xmas_header(url: str) -> str:
    """Token «x-mas» que FotMob exige en las llamadas a /api/data/*."""
    parts = urlsplit(url)
    path = parts.path + (f"?{parts.query}" if parts.query else "")
    body = {
        "url": path,
        "code": int(time.time() * 1000),
        "foo": _XMAS_FOO,
        "buildTime": _XMAS_BUILD_TIME,
    }
    raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False)
    signature = hashlib.md5((raw + _XMAS_SECRET).encode("utf-8")).hexdigest().upper()
    token = json.dumps(
        {"body": body, "signature": signature}, separators=(",", ":"), ensure_ascii=False
    )
    return base64.b64encode(token.encode("utf-8")).decode("ascii")


@_ttl_cache(maxsize=128, persist=True)
def _heatmap_json(url: str) -> dict:
    res = _session.get(url, timeout=40, headers={"x-mas": _xmas_header(url)})
    res.raise_for_status()
    return res.json()


def _heatmaps(page: dict) -> dict[str, list[list[float]]]:
    """Mapa de calor de cada jugador: lista de puntos (x, y) normalizados 0-100.

    FotMob entrega un SVG por jugador dentro de `players` (clave 'p<id>'); cada
    `<circle>` es una muestra de presencia. Se normaliza al mismo sistema 0-100
    que usan los tiros para poder pintarlo en el mismo tipo de campo.
    """
    rel = (page.get("content") or {}).get("heatmapUrl")
    if not rel:
        return {}
    url = rel if rel.startswith("http") else f"https://www.fotmob.com{rel}"
    try:
        players = _heatmap_json(url).get("players") or {}
    except Exception:
        return {}

    out: dict[str, list[list[float]]] = {}
    for key, svg in players.items():
        pid = key[1:] if key.startswith("p") else key
        points = [
            [round(float(x) / _HEAT_W * 100, 1), round(float(y) / _HEAT_H * 100, 1)]
            for x, y in _HEAT_POINT.findall(svg)
        ]
        if points:
            out[str(pid)] = points
    return out


def _momentum(content: dict) -> list[dict]:
    """Momentum minuto a minuto (positivo = local, negativo = visitante)."""
    data = ((content.get("momentum") or {}).get("main") or {}).get("data") or []
    return [{"minute": d.get("minute"), "value": d.get("value")} for d in data]


# Tramos de 15 minutos usados para situar el momentum en el tiempo.
_MOMENTUM_PHASES: tuple[tuple[int, int], ...] = (
    (0, 15), (16, 30), (31, 45), (46, 60), (61, 75), (76, 90),
)


def _momentum_profile(
    fixtures: list[dict], pages: dict[int, dict], team_id: int
) -> dict:
    """Momentum medio del equipo por fases del partido (perspectiva propia).

    FotMob marca cada minuto con un valor: positivo si domina el local,
    negativo si domina el visitante. Se invierte para el visitante, de modo
    que un valor positivo siempre significa "domina nuestro equipo". Sirve
    para detectar tendencias como arrancar presionando alto, crecer tras el
    descanso o sufrir en el tramo final.
    """
    by_phase: dict[str, list[float]] = {
        f"{start}-{end}": [] for start, end in _MOMENTUM_PHASES
    }
    all_values: list[float] = []
    match_averages: list[float] = []
    for match in fixtures:
        page = pages.get(match["match_id"])
        if not page:
            continue
        sign = 1.0 if match["home_id"] == team_id else -1.0
        values: list[float] = []
        for point in _momentum(page.get("content") or {}):
            minute = point.get("minute")
            value = point.get("value")
            if minute is None or value is None:
                continue
            oriented = float(value) * sign
            values.append(oriented)
            all_values.append(oriented)
            for start, end in _MOMENTUM_PHASES:
                if start <= int(minute) <= end:
                    by_phase[f"{start}-{end}"].append(oriented)
                    break
        if values:
            match_averages.append(sum(values) / len(values))
    if not all_values:
        return {"matches": 0}
    phase_means = {
        key: round(sum(values) / len(values), 2)
        for key, values in by_phase.items()
        if values
    }
    return {
        "matches": len(match_averages),
        "average": round(sum(all_values) / len(all_values), 2),
        "by_phase": phase_means,
        "strongest_phase": max(phase_means, key=phase_means.get) if phase_means else None,
        "weakest_phase": min(phase_means, key=phase_means.get) if phase_means else None,
        "first_15": phase_means.get("0-15"),
        "last_15": phase_means.get("76-90"),
        "per_match_spread": (
            round(max(match_averages) - min(match_averages), 2)
            if len(match_averages) > 1
            else 0.0
        ),
    }


def _flank(avg_y: float | None) -> str:
    """Carril del jugador en su propia perspectiva (derecha ≈ y alta)."""
    if avg_y is None:
        return "centro"
    if avg_y <= 0.4:
        return "izquierda"
    if avg_y >= 0.6:
        return "derecha"
    return "centro"


_FLANK_MIRROR = {"izquierda": "derecha", "derecha": "izquierda", "centro": "centro"}


def _lineup_player(p: dict) -> dict:
    lay = p.get("horizontalLayout") or {}
    perf = p.get("performance") or {}
    return {
        "id": p.get("id"),
        "name": p.get("name"),
        "shirt": p.get("shirtNumber"),
        "rating": perf.get("rating"),
        "x": lay.get("x"),
        "y": lay.get("y"),
    }


def _lineup_side(team: dict) -> dict:
    return {
        "formation": team.get("formation"),
        "coach": (team.get("coach") or {}).get("name"),
        "starters": [_lineup_player(p) for p in (team.get("starters") or [])],
        "subs": [_lineup_player(p) for p in (team.get("subs") or [])],
    }


def _lineups(content: dict) -> dict | None:
    lineup = content.get("lineup") or {}
    if not lineup.get("homeTeam") or not lineup.get("awayTeam"):
        return None
    return {
        "home": _lineup_side(lineup["homeTeam"]),
        "away": _lineup_side(lineup["awayTeam"]),
    }


def _weather(content: dict) -> dict | None:
    w = content.get("weather") or {}
    if not w:
        return None
    return {
        "temperature": w.get("temperature"),
        "wind": w.get("windSpeed"),
        "humidity": w.get("relativeHumidity"),
        "precipitation": w.get("precipitation"),
        "description": w.get("description"),
    }


def match_details(match_id: int) -> dict:
    """Ficha completa de un partido de la temporada actual."""
    page = _match_page(match_id)
    general = page.get("general") or {}
    content = page.get("content") or {}
    facts = content.get("matchFacts") or {}
    info_box = facts.get("infoBox") or {}

    home = general.get("homeTeam") or {}
    away = general.get("awayTeam") or {}

    shot_data = _shots(content, home.get("id"), away.get("id"), home, away)

    highlights = None
    raw_highlights = facts.get("highlights")
    if raw_highlights and raw_highlights.get("url"):
        highlights = {
            "url": raw_highlights["url"],
            "image": raw_highlights.get("image"),
        }

    stadium = info_box.get("Stadium") or {}
    referee = info_box.get("Referee") or {}

    zones = content.get("attackingZones") or {}
    attacking_zones = None
    if zones.get("home") and zones.get("away"):
        attacking_zones = {
            "home": zones["home"].get("total"),
            "away": zones["away"].get("total"),
        }

    potm = facts.get("playerOfTheMatch")
    player_of_the_match = None
    if potm:
        player_of_the_match = {
            "name": (potm.get("name") or {}).get("fullName"),
            "team": potm.get("teamName"),
            "rating": (potm.get("rating") or {}).get("num"),
        }

    return i18n.localize_payload({
        "match_id": match_id,
        "league": general.get("leagueName"),
        "round": general.get("matchRound"),
        "info": {
            "date": (info_box.get("Match Date") or {}).get("utcTime"),
            "stadium": stadium.get("name"),
            "city": stadium.get("city"),
            "referee": referee.get("text"),
            "attendance": _attendance(info_box.get("Attendance")),
        },
        "weather": _weather(content),
        "highlights": highlights,
        "home": shot_data["home"],
        "away": shot_data["away"],
        "shots": shot_data["shots"],
        "team_stats": _team_stats(content),
        "players": _players(content, _heatmaps(page)),
        "lineups": _lineups(content),
        "momentum": _momentum(content),
        "attacking_zones": attacking_zones,
        "player_of_the_match": player_of_the_match,
    })


def _percent_from_text(value: str) -> float | None:
    match = re.search(r"(-?\d+(?:\.\d+)?)\s*%", value or "")
    return float(match.group(1)) if match else None


def _mean(values: list[float | int | None]) -> float | None:
    valid = [float(value) for value in values if value is not None]
    return round(sum(valid) / len(valid), 2) if valid else None


def _zone_percent(zone: dict | None) -> dict[str, float]:
    zone = zone or {}
    values = {
        "left": float(zone.get("left") or 0),
        "center": float(zone.get("center") or 0),
        "right": float(zone.get("right") or 0),
    }
    total = sum(values.values())
    return {
        key: round(value / total * 100, 1) if total else 0.0
        for key, value in values.items()
    }


def _team_match_observation(match: dict, page: dict, team_id: int) -> dict:
    """Extrae solo métricas comparables de un partido para el análisis de equipo."""
    content = page.get("content") or {}
    home = match["home_id"] == team_id
    side = "home" if home else "away"
    opponent_side = "away" if home else "home"
    stats = {stat["key"]: stat for stat in _team_stats(content)}

    def value(key: str) -> float | None:
        stat = stats.get(key)
        return float(stat[side]) if stat else None

    def percentage(key: str) -> float | None:
        stat = stats.get(key)
        return _percent_from_text(stat[f"{side}_text"]) if stat else None

    def opponent_value(key: str) -> float | None:
        stat = stats.get(key)
        return float(stat[opponent_side]) if stat else None

    zones = content.get("attackingZones") or {}
    team_zones = (zones.get(side) or {}).get("total") or {}
    opponent_zones = (zones.get(opponent_side) or {}).get("total") or {}
    lineup = content.get("lineup") or {}
    lineup_side = lineup.get("homeTeam" if home else "awayTeam") or {}
    return {
        "match_id": match["match_id"],
        "date": match["date"],
        "opponent": match["away"] if home else match["home"],
        "venue": "home" if home else "away",
        "goals_for": match["home_score"] if home else match["away_score"],
        "goals_against": match["away_score"] if home else match["home_score"],
        "possession": value("BallPossesion"),
        "pass_accuracy": percentage("accurate_passes"),
        "shots_for": value("total_shots"),
        "shots_against": opponent_value("total_shots"),
        "xg_for": value("expected_goals"),
        "xg_against": opponent_value("expected_goals"),
        "long_balls": value("long_balls_accurate"),
        "crosses": value("accurate_crosses"),
        "tackles": value("matchstats.headers.tackles"),
        "interceptions": value("interceptions"),
        "clearances": value("clearances"),
        "blocks": value("shot_blocks"),
        "box_touches": value("touches_opp_box"),
        "big_chances": value("big_chance"),
        "fouls": value("fouls"),
        "yellow_cards": value("yellow_cards"),
        "red_cards": value("red_cards"),
        "offsides": value("Offsides"),
        "corners": value("corners"),
        "xg_set_play": value("expected_goals_set_play"),
        "formation": lineup_side.get("formation"),
        "coach": (lineup_side.get("coach") or {}).get("name"),
        "attack_zones": _zone_percent(team_zones),
        "opponent_attack_zones": _zone_percent(opponent_zones),
    }


def _pattern_insights(
    observations: list[dict],
    averages: dict[str, float | None],
    zones: dict[str, float],
    opponent_zones: dict[str, float],
    sample_count: int,
) -> list[dict]:
    """Convierte tendencias agregadas en observaciones legibles y prudentes."""
    insights: list[dict] = []
    confidence = "alta" if sample_count >= 8 else "media" if sample_count >= 5 else "baja"

    def add_insight(kind: str, title: str, text: str) -> None:
        insights.append(
            {"kind": kind, "title": title, "text": text, "confidence": confidence}
        )

    lane_names = {
        "left": i18n.pick("izquierdo", "left"),
        "center": i18n.pick("central", "central"),
        "right": i18n.pick("derecho", "right"),
    }

    if sample_count:
        dominant_lane = max(zones, key=zones.get)
        add_insight(
            "attack",
            i18n.pick("Canal de ataque más utilizado", "Most used attacking channel"),
            i18n.pick(
                f"El {lane_names[dominant_lane]} concentra de media el {zones[dominant_lane]:.0f}% "
                "de la distribución de sus ataques.",
                f"The {lane_names[dominant_lane]} channel accounts for an average of "
                f"{zones[dominant_lane]:.0f}% of their attacking distribution.",
            ),
        )
        possession = averages.get("possession")
        accuracy = averages.get("pass_accuracy")
        if possession is not None and accuracy is not None and possession >= 55 and accuracy >= 82:
            add_insight(
                "attack",
                i18n.pick("Perfil de control", "Control profile"),
                i18n.pick(
                    f"Combina {possession:.0f}% de posesión con {accuracy:.0f}% de precisión de pase.",
                    f"Combines {possession:.0f}% possession with {accuracy:.0f}% pass accuracy.",
                ),
            )
        if averages.get("long_balls") is not None and averages["long_balls"] >= 15:
            add_insight(
                "attack",
                i18n.pick("Progresión directa", "Direct progression"),
                i18n.pick(
                    f"Completa {averages['long_balls']:.1f} balones largos por partido de media.",
                    f"Completes {averages['long_balls']:.1f} accurate long balls per match on average.",
                ),
            )
        if averages.get("crosses") is not None and averages["crosses"] >= 4:
            add_insight(
                "attack",
                i18n.pick("Uso de las bandas", "Use of the flanks"),
                i18n.pick(
                    f"Registra {averages['crosses']:.1f} centros precisos por partido de media.",
                    f"Registers {averages['crosses']:.1f} accurate crosses per match on average.",
                ),
            )
        if (
            averages.get("shots_for") is not None
            and averages.get("xg_for") is not None
            and averages["shots_for"] >= 14
            and averages["xg_for"] >= 1.4
        ):
            add_insight(
                "attack",
                i18n.pick("Volumen de ocasiones", "Volume of chances"),
                i18n.pick(
                    f"Promedia {averages['shots_for']:.1f} tiros y {averages['xg_for']:.2f} xG por partido.",
                    f"Averages {averages['shots_for']:.1f} shots and {averages['xg_for']:.2f} xG per match.",
                ),
            )

        allowed_xg = averages.get("xg_against")
        allowed_shots = averages.get("shots_against")
        if allowed_xg is not None and allowed_shots is not None and allowed_xg <= 1 and allowed_shots <= 10:
            add_insight(
                "defense",
                i18n.pick("Limita las ocasiones rivales", "Limits rival chances"),
                i18n.pick(
                    f"Concede {allowed_shots:.1f} tiros y {allowed_xg:.2f} xG por partido de media.",
                    f"Concedes {allowed_shots:.1f} shots and {allowed_xg:.2f} xG per match on average.",
                ),
            )
        elif allowed_xg is not None and allowed_xg >= 1.5:
            add_insight(
                "defense",
                i18n.pick("Ocasiones concedidas", "Chances conceded"),
                i18n.pick(
                    f"Los rivales generan {allowed_xg:.2f} xG por partido de media; conviene revisar "
                    "si el daño llega por volumen o por ocasiones de alta calidad.",
                    f"Rivals generate {allowed_xg:.2f} xG per match on average; worth checking "
                    "whether the damage comes from volume or from high-quality chances.",
                ),
            )
        defensive_actions = (averages.get("tackles") or 0) + (averages.get("interceptions") or 0)
        if defensive_actions >= 18:
            add_insight(
                "defense",
                i18n.pick("Actividad defensiva", "Defensive activity"),
                i18n.pick(
                    f"Promedia {defensive_actions:.1f} entradas e intercepciones por partido; "
                    "la cifra no indica por sí sola en qué altura del campo ocurren.",
                    f"Averages {defensive_actions:.1f} tackles and interceptions per match; "
                    "the figure alone does not show at what height of the pitch they happen.",
                ),
            )
        rival_lane = max(opponent_zones, key=opponent_zones.get)
        add_insight(
            "defense",
            i18n.pick("Por dónde progresan los rivales", "Where rivals progress"),
            i18n.pick(
                f"Los ataques rivales se concentran más por el carril {lane_names[rival_lane]} "
                f"({opponent_zones[rival_lane]:.0f}% de media).",
                f"Rival attacks concentrate most down the {lane_names[rival_lane]} channel "
                f"({opponent_zones[rival_lane]:.0f}% on average).",
            ),
        )

    if sample_count and (averages.get("yellow_cards") or 0) >= 2.5:
        add_insight(
            "discipline",
            i18n.pick("Carga de tarjetas", "Card load"),
            i18n.pick(
                f"Recibe {averages['yellow_cards']:.1f} amarillas por partido de media; revisa "
                "si se concentran en ciertos jugadores o fases del encuentro.",
                f"Receives {averages['yellow_cards']:.1f} yellow cards per match on average; check "
                "whether they cluster around certain players or phases of the match.",
            ),
        )
    if sample_count and (averages.get("fouls") or 0) >= 14:
        add_insight(
            "discipline",
            i18n.pick("Faltas cometidas", "Fouls committed"),
            i18n.pick(
                f"Promedia {averages['fouls']:.1f} faltas por partido.",
                f"Averages {averages['fouls']:.1f} fouls per match.",
            ),
        )
    if sample_count and (averages.get("xg_set_play") or 0) >= 0.3:
        add_insight(
            "attack",
            i18n.pick("Amenaza a balón parado", "Set-piece threat"),
            i18n.pick(
                f"Genera {averages['xg_set_play']:.2f} xG por partido a balón parado.",
                f"Generates {averages['xg_set_play']:.2f} xG per match from set pieces.",
            ),
        )

    return insights


def team_patterns(
    league: str, season: str, team_id: int, limit: int = 10
) -> dict:
    """Agrega partidos recientes para hallar tendencias ofensivas y defensivas.

    FotMob no incluye las coordenadas de todas las acciones defensivas. El
    informe describe zonas de ataque, ocasiones concedidas y acciones, pero
    evita atribuir eficacia defensiva espacial que la fuente no permite medir.
    """
    team_matches = list_matches(league, season, team_id)
    team_name = next(
        (
            match["home"] if match["home_id"] == team_id else match["away"]
            for match in team_matches
        ),
        str(team_id),
    )
    fixtures = [match for match in team_matches if match["finished"]]
    selected = fixtures[: max(1, min(limit, 20))]
    observations: list[dict] = []
    errors = 0

    if selected:
        with ThreadPoolExecutor(max_workers=min(5, len(selected))) as pool:
            pending = {
                pool.submit(_match_page, match["match_id"]): match
                for match in selected
            }
            for future in as_completed(pending):
                match = pending[future]
                try:
                    page = future.result()
                    observation = _team_match_observation(match, page, team_id)
                    observations.append(observation)
                except Exception:
                    errors += 1

    observations.sort(key=lambda row: (row["date"], row["match_id"]))
    metric_keys = (
        "goals_for",
        "goals_against",
        "possession",
        "pass_accuracy",
        "shots_for",
        "shots_against",
        "xg_for",
        "xg_against",
        "long_balls",
        "crosses",
        "tackles",
        "interceptions",
        "clearances",
        "blocks",
        "box_touches",
        "big_chances",
        "fouls",
        "yellow_cards",
        "red_cards",
        "offsides",
        "corners",
        "xg_set_play",
    )
    averages = {
        key: _mean([row.get(key) for row in observations])
        for key in metric_keys
    }

    def average_zones(key: str) -> dict[str, float]:
        if not observations:
            return {"left": 0.0, "center": 0.0, "right": 0.0}
        return {
            lane: round(
                sum(row[key][lane] for row in observations) / len(observations), 1
            )
            for lane in ("left", "center", "right")
        }

    zones = average_zones("attack_zones")
    opponent_zones = average_zones("opponent_attack_zones")
    sample_count = len(observations)
    insights = _pattern_insights(observations, averages, zones, opponent_zones, sample_count)

    venue_splits = {}
    for venue in ("home", "away"):
        rows = [row for row in observations if row["venue"] == venue]
        venue_splits[venue] = {
            "matches": len(rows),
            "goals_for": _mean([row["goals_for"] for row in rows]),
            "goals_against": _mean([row["goals_against"] for row in rows]),
            "possession": _mean([row["possession"] for row in rows]),
            "xg_for": _mean([row["xg_for"] for row in rows]),
            "xg_against": _mean([row["xg_against"] for row in rows]),
        }

    formation_rows: dict[str, list[dict]] = {}
    for row in observations:
        if row.get("formation"):
            formation_rows.setdefault(row["formation"], []).append(row)
    formation_usage = []
    for formation, rows in formation_rows.items():
        points = [
            3 if m["goals_for"] > m["goals_against"] else
            1 if m["goals_for"] == m["goals_against"] else 0
            for m in rows
            if m["goals_for"] is not None and m["goals_against"] is not None
        ]
        formation_usage.append(
            {
                "formation": formation,
                "matches": len(rows),
                "share": round(len(rows) / max(sample_count, 1) * 100, 1),
                "goals_for": _mean([m["goals_for"] for m in rows]),
                "goals_against": _mean([m["goals_against"] for m in rows]),
                "xg_for": _mean([m["xg_for"] for m in rows]),
                "xg_against": _mean([m["xg_against"] for m in rows]),
                "points_per_match": _mean(points),
            }
        )
    formation_usage.sort(key=lambda row: row["matches"], reverse=True)
    coaches = sorted({row["coach"] for row in observations if row.get("coach")})

    return i18n.localize_payload({
        "league": league,
        "season": season,
        "team": {"id": team_id, "name": team_name},
        "sample": {
            "requested": limit,
            "analyzed": sample_count,
            "available": len(fixtures),
            "failed": errors,
        },
        "metrics": averages,
        "attack_zones": zones,
        "opponent_attack_zones": opponent_zones,
        "venue_splits": venue_splits,
        "formation_usage": formation_usage,
        "coaches": coaches,
        "insights": insights,
        "matches": observations,
        "method_note": i18n.pick(
            "Tendencias cuantitativas, no causalidad. FotMob no proporciona coordenadas "
            "completas de entradas/intercepciones; las zonas defensivas describen por dónde "
            "atacan los rivales, no dónde se recupera el balón.",
            "Quantitative trends, not causation. FotMob does not provide full coordinates "
            "for tackles/interceptions; the defensive zones describe where rivals attack, "
            "not where the ball is recovered.",
        ),
    })


def _position_value(player: dict, group: str, label: str, field: str = "value"):
    return _val(_block(player, group), label, field)


def _lineup_candidate_rows(
    team_id: int,
    team_name: str,
    fixtures: list[dict],
    pages: dict[int, dict],
    requested: int,
    failed: int,
    player_context: dict[int, dict],
    availability_alerts: list[dict],
    recovery_days: int | None,
) -> dict:
    players: dict[int, dict] = {}
    formations: Counter[str] = Counter()
    coaches: Counter[str] = Counter()
    analyzed = 0

    for fixture_index, match in enumerate(fixtures):
        page = pages.get(match["match_id"])
        if not page:
            continue
        content = page.get("content") or {}
        raw_lineup = content.get("lineup") or {}
        raw_team = next(
            (
                raw_lineup.get(key) or {}
                for key in ("homeTeam", "awayTeam")
                if raw_lineup.get(key)
                and int(raw_lineup[key].get("id") or 0) == team_id
            ),
            None,
        )
        if not raw_team:
            continue
        starters = raw_team.get("starters") or []
        if len(starters) < 8:
            continue
        analyzed += 1
        formation = str(raw_team.get("formation") or "")
        if formation:
            formations[formation] += 1
        coach = (raw_team.get("coach") or {}).get("name")
        if coach:
            coaches[str(coach)] += 1

        for player in (raw_team.get("starters") or []) + (raw_team.get("subs") or []):
            try:
                player_id = int(player.get("id"))
            except (TypeError, ValueError):
                continue
            row = players.setdefault(
                player_id,
                {
                    "id": player_id,
                    "name": player.get("name") or i18n.pick(f"Jugador {player_id}", f"Player {player_id}"),
                    "shirt": player.get("shirtNumber"),
                    "usual_position": player.get("usualPlayingPositionId"),
                    "starts": 0,
                    "appearances": 0,
                    "minutes": 0.0,
                    "rating_total": 0.0,
                    "rating_count": 0,
                    "goals": 0.0,
                    "assists": 0.0,
                    "xa": 0.0,
                    "chances_created": 0.0,
                    "accurate_passes": 0.0,
                    "total_passes": 0.0,
                    "defensive_actions": 0.0,
                    "tackles": 0.0,
                    "interceptions": 0.0,
                    "recoveries": 0.0,
                    "last3_minutes": 0.0,
                    "ratings": [],
                    "x": [],
                    "y": [],
                },
            )
            row["name"] = player.get("name") or row["name"]
            row["shirt"] = player.get("shirtNumber") or row["shirt"]
            if player.get("usualPlayingPositionId") is not None:
                row["usual_position"] = player.get("usualPlayingPositionId")
            layout = player.get("horizontalLayout") or {}
            if isinstance(layout.get("x"), (int, float)):
                row["x"].append(float(layout["x"]))
            if isinstance(layout.get("y"), (int, float)):
                row["y"].append(float(layout["y"]))
            if any(player is starter for starter in starters):
                row["starts"] += 1

        for player in (content.get("playerStats") or {}).values():
            if int(player.get("teamId") or 0) != team_id:
                continue
            try:
                player_id = int(player.get("id"))
            except (TypeError, ValueError):
                continue
            top = _block(player, "top_stats")
            minutes = _val(top, "Minutes played") or 0
            if minutes <= 0:
                continue
            row = players.setdefault(
                player_id,
                {
                    "id": player_id,
                    "name": player.get("name") or i18n.pick(f"Jugador {player_id}", f"Player {player_id}"),
                    "shirt": player.get("shirtNumber"),
                    "usual_position": None,
                    "starts": 0,
                    "appearances": 0,
                    "minutes": 0.0,
                    "rating_total": 0.0,
                    "rating_count": 0,
                    "goals": 0.0,
                    "assists": 0.0,
                    "xa": 0.0,
                    "chances_created": 0.0,
                    "accurate_passes": 0.0,
                    "total_passes": 0.0,
                    "defensive_actions": 0.0,
                    "tackles": 0.0,
                    "interceptions": 0.0,
                    "recoveries": 0.0,
                    "last3_minutes": 0.0,
                    "ratings": [],
                    "x": [],
                    "y": [],
                },
            )
            row["name"] = player.get("name") or row["name"]
            row["appearances"] += 1
            row["minutes"] += float(minutes)
            if fixture_index < 3:
                row["last3_minutes"] += float(minutes)
            rating = _val(top, "FotMob rating")
            if isinstance(rating, (int, float)):
                row["rating_total"] += float(rating)
                row["rating_count"] += 1
                row["ratings"].append((fixture_index, float(rating)))
            row["goals"] += float(_val(top, "Goals") or 0)
            row["assists"] += float(_val(top, "Assists") or 0)
            row["xa"] += float(_val(top, "Expected assists (xA)") or 0)
            row["chances_created"] += float(_val(top, "Chances created") or 0)
            row["accurate_passes"] += float(_val(top, "Accurate passes") or 0)
            row["total_passes"] += float(_val(top, "Accurate passes", "total") or 0)
            row["defensive_actions"] += float(_val(top, "Defensive actions") or 0)
            for label, key in (
                ("Tackles", "tackles"),
                ("Interceptions", "interceptions"),
                ("Recoveries", "recoveries"),
            ):
                row[key] += float(_position_value(player, "defense", label) or 0)

    selected_formation, selected_count = (
        formations.most_common(1)[0] if formations else ("4-3-3", 0)
    )
    line_counts = [int(value) for value in re.findall(r"\d+", selected_formation)]
    if not line_counts or sum(line_counts) != 10:
        line_counts = [4, 3, 3]
        selected_formation = "4-3-3"
    quotas = [1, *line_counts]
    line_centers = [0.1 + (0.77 * index / (len(quotas) - 1)) for index in range(len(quotas))]

    def score(row: dict) -> float:
        start_rate = row["starts"] / max(analyzed, 1)
        rating = row["rating_total"] / row["rating_count"] if row["rating_count"] else 6.0
        avg_minutes = row["minutes"] / row["appearances"] if row["appearances"] else 0.0
        context = player_context.get(row["id"], {})
        availability = context.get("availability") or {}
        season_minutes = context.get("season_minutes")
        season_appearances = context.get("season_appearances") or 0
        season_load = (
            season_minutes / (season_appearances * 90)
            if season_minutes is not None and season_appearances
            else 0
        )
        rest_penalty = (
            0.12
            if recovery_days is not None
            and recovery_days <= 4
            and row["last3_minutes"] >= 240
            else 0
        )
        season_load_penalty = 0.04 if season_appearances >= 5 and season_load >= 0.85 else 0
        availability_penalty = (
            0.35
            if availability.get("status") == "suspension_reported"
            else 0.22
            if availability.get("status") == "injury_reported"
            else 0
        )
        return (
            start_rate * 0.72
            + max(0.0, min(10.0, rating)) / 10 * 0.18
            + min(avg_minutes / 90, 1.0) * 0.10
            - rest_penalty
            - season_load_penalty
            - availability_penalty
        )

    candidates = []
    for row in players.values():
        if row["starts"] == 0 and row["appearances"] == 0:
            continue
        avg_x = sum(row["x"]) / len(row["x"]) if row["x"] else None
        avg_y = sum(row["y"]) / len(row["y"]) if row["y"] else None
        if avg_x is not None:
            line_index = min(
                range(len(line_centers)),
                key=lambda index: abs(avg_x - line_centers[index]),
            )
        else:
            usual_position = row["usual_position"]
            line_index = (
                0 if usual_position == 0 else
                1 if usual_position == 1 else
                len(quotas) - 1 if usual_position == 3 else
                min(2, len(quotas) - 2)
            )
        minutes = row["minutes"]
        context = player_context.get(row["id"], {})
        availability = context.get("availability") or {
            "status": "unknown",
            "reason": None,
            "expected_return": None,
            "confirmed_unavailable": False,
            "exclude_from_xi": False,
            "returning_from": None,
        }
        avg_rating = (
            row["rating_total"] / row["rating_count"]
            if row["rating_count"]
            else None
        )
        recent_ratings = [value for _, value in row["ratings"][:3]]
        previous_ratings = [value for _, value in row["ratings"][3:6]]
        recent_rating = (
            round(sum(recent_ratings) / len(recent_ratings), 2)
            if recent_ratings
            else None
        )
        previous_rating = (
            round(sum(previous_ratings) / len(previous_ratings), 2)
            if previous_ratings
            else None
        )
        if recent_rating is not None and previous_rating is not None:
            delta = recent_rating - previous_rating
            rating_trend = (
                "sube" if delta >= 0.15 else "baja" if delta <= -0.15 else "estable"
            )
        else:
            rating_trend = "sin muestra"
        goals_per90 = round(row["goals"] / minutes * 90, 2) if minutes else 0.0
        assists_per90 = round(row["assists"] / minutes * 90, 2) if minutes else 0.0
        xa_per90 = round(row["xa"] / minutes * 90, 2) if minutes else 0.0
        chances_per90 = round(row["chances_created"] / minutes * 90, 2) if minutes else 0.0
        defensive_index = (
            round(
                (
                    row["defensive_actions"] + row["tackles"]
                    + row["interceptions"] + row["recoveries"]
                ) / minutes * 90,
                1,
            )
            if minutes
            else 0.0
        )
        threat_raw = (
            goals_per90 * 3.0
            + assists_per90 * 2.0
            + xa_per90 * 2.0
            + chances_per90 * 0.7
        )
        candidates.append(
            {
                **row,
                "line_index": line_index,
                "avg_x": avg_x,
                "avg_y": avg_y,
                "flank": _flank(avg_y),
                "score": score(row),
                "average_rating": round(avg_rating, 2) if avg_rating is not None else None,
                "recent_rating": recent_rating,
                "previous_rating": previous_rating,
                "rating_trend": rating_trend,
                "average_minutes": round(minutes / row["appearances"], 1) if row["appearances"] else 0.0,
                "starts_pct": round(row["starts"] / max(analyzed, 1) * 100),
                "season_minutes": context.get("season_minutes"),
                "minutes_last3": round(row["last3_minutes"]),
                "yellow_cards": context.get("yellow_cards"),
                "red_cards": context.get("red_cards"),
                "availability": availability,
                "rest_advice": (
                    "consider_less_minutes"
                    if recovery_days is not None
                    and recovery_days <= 4
                    and row["last3_minutes"] >= 240
                    else "normal"
                ),
                "goals_per90": goals_per90,
                "assists_per90": assists_per90,
                "xa_per90": xa_per90,
                "chances_created_per90": chances_per90,
                "threat_raw": threat_raw,
                "defensive_index": defensive_index,
                "pass_pct": (
                    round(row["accurate_passes"] / row["total_passes"] * 100, 1)
                    if row["total_passes"]
                    else None
                ),
                "defensive_actions_per90": round(row["defensive_actions"] / minutes * 90, 1) if minutes else 0.0,
                "tackles_per90": round(row["tackles"] / minutes * 90, 1) if minutes else 0.0,
                "interceptions_per90": round(row["interceptions"] / minutes * 90, 1) if minutes else 0.0,
                "recoveries_per90": round(row["recoveries"] / minutes * 90, 1) if minutes else 0.0,
            }
        )

    max_threat = max((row["threat_raw"] for row in candidates), default=0.0)
    for row in candidates:
        row["threat_score"] = (
            round(row["threat_raw"] / max_threat * 100) if max_threat > 0 else 0
        )

    positions = []
    for index, quota in enumerate(quotas):
        group = sorted(
            (
                row for row in candidates
                if row["line_index"] == index
                and not row["availability"]["exclude_from_xi"]
            ),
            key=lambda row: (row["score"], row["starts"], row["average_rating"] or 0),
            reverse=True,
        )
        positions.extend(group[:quota])
    selected_ids = {row["id"] for row in positions}
    if len(positions) < 11:
        remaining = sorted(
            (
                row for row in candidates
                if row["id"] not in selected_ids
                and not row["availability"]["exclude_from_xi"]
            ),
            key=lambda row: (row["score"], row["starts"], row["average_rating"] or 0),
            reverse=True,
        )
        counts = Counter(row["line_index"] for row in positions)
        for row in remaining:
            if len(positions) >= 11:
                break
            target = next(
                (index for index, quota in enumerate(quotas) if counts[index] < quota),
                None,
            )
            if target is None:
                break
            positions.append({**row, "line_index": target})
            counts[target] += 1

    role_for = lambda index: (
        "Portero" if index == 0 else
        "Defensa" if index == 1 else
        "Ataque" if index == len(quotas) - 1 else
        "Medio"
    )
    starters = []
    player_rows = []
    for index, quota in enumerate(quotas):
        line_players = [row for row in positions if row["line_index"] == index]
        line_players.sort(key=lambda row: row["avg_y"] if row["avg_y"] is not None else 0.5)
        for player_index, row in enumerate(line_players):
            x = row["avg_x"] if row["avg_x"] is not None else line_centers[index]
            y = row["avg_y"] if row["avg_y"] is not None else (
                (player_index + 1) / (len(line_players) + 1)
            )
            x = max(0.04, min(0.96, x))
            y = max(0.04, min(0.96, y))
            role = role_for(index)
            starters.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "shirt": row["shirt"],
                    "rating": row["average_rating"],
                    "x": round(x, 3),
                    "y": round(y, 3),
                }
            )
            player_rows.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "shirt": row["shirt"],
                    "role": role,
                    "flank": row["flank"],
                    "avg_y": round(row["avg_y"], 2) if row["avg_y"] is not None else None,
                    "starts": row["starts"],
                    "appearances": row["appearances"],
                    "starts_pct": row["starts_pct"],
                    "average_rating": row["average_rating"],
                    "recent_rating": row["recent_rating"],
                    "previous_rating": row["previous_rating"],
                    "rating_trend": row["rating_trend"],
                    "average_minutes": row["average_minutes"],
                    "season_minutes": row["season_minutes"],
                    "minutes_last3": row["minutes_last3"],
                    "yellow_cards": row["yellow_cards"],
                    "red_cards": row["red_cards"],
                    "availability": row["availability"],
                    "returning_from": row["availability"].get("returning_from"),
                    "rest_advice": row["rest_advice"],
                    "goals_per90": row["goals_per90"],
                    "assists_per90": row["assists_per90"],
                    "xa_per90": row["xa_per90"],
                    "chances_created_per90": row["chances_created_per90"],
                    "threat_score": row["threat_score"],
                    "pass_pct": row["pass_pct"],
                    "defensive_actions_per90": row["defensive_actions_per90"],
                    "defensive_index": row["defensive_index"],
                    "tackles_per90": row["tackles_per90"],
                    "interceptions_per90": row["interceptions_per90"],
                    "recoveries_per90": row["recoveries_per90"],
                }
            )

    used = {row["id"] for row in player_rows}
    alternatives = sorted(
        (
            row for row in candidates
            if row["id"] not in used
            and not row["availability"]["exclude_from_xi"]
        ),
        key=lambda row: (row["score"], row["starts"], row["average_rating"] or 0),
        reverse=True,
    )[:5]
    formation_rows = [
        {"formation": name, "matches": count, "share": round(count / max(analyzed, 1) * 100, 1)}
        for name, count in formations.most_common(3)
    ]
    lineup = {
        "formation": selected_formation,
        "coach": coaches.most_common(1)[0][0] if coaches else None,
        "starters": starters,
        "subs": [],
    }
    return {
        "team": {"id": team_id, "name": team_name},
        "sample": {
            "requested": requested,
            "analyzed": analyzed,
            "available": len(fixtures),
            "failed": failed,
        },
        "formation": selected_formation,
        "formation_matches": selected_count,
        "formation_share": round(selected_count / max(analyzed, 1) * 100, 1),
        "formations": formation_rows,
        "lineup": lineup,
        "players": player_rows,
        "alternatives": [
            {
                "id": row["id"],
                "name": row["name"],
                "role": role_for(row["line_index"]),
                "flank": row["flank"],
                "avg_y": round(row["avg_y"], 2) if row["avg_y"] is not None else None,
                "starts": row["starts"],
                "starts_pct": row["starts_pct"],
                "average_rating": row["average_rating"],
                "recent_rating": row["recent_rating"],
                "rating_trend": row["rating_trend"],
                "average_minutes": row["average_minutes"],
                "season_minutes": row["season_minutes"],
                "minutes_last3": row["minutes_last3"],
                "yellow_cards": row["yellow_cards"],
                "red_cards": row["red_cards"],
                "availability": row["availability"],
                "returning_from": row["availability"].get("returning_from"),
                "rest_advice": row["rest_advice"],
                "goals_per90": row["goals_per90"],
                "assists_per90": row["assists_per90"],
                "xa_per90": row["xa_per90"],
                "chances_created_per90": row["chances_created_per90"],
                "threat_score": row["threat_score"],
                "defensive_index": row["defensive_index"],
            }
            for row in alternatives
        ],
        "threats": [
            {
                "id": row["id"],
                "name": row["name"],
                "role": role_for(row["line_index"]),
                "flank": row["flank"],
                "avg_y": round(row["avg_y"], 2) if row["avg_y"] is not None else None,
                "threat_score": row["threat_score"],
                "recent_rating": row["recent_rating"],
                "rating_trend": row["rating_trend"],
                "goals_per90": row["goals_per90"],
                "assists_per90": row["assists_per90"],
                "xa_per90": row["xa_per90"],
                "chances_created_per90": row["chances_created_per90"],
                "starts_pct": row["starts_pct"],
            }
            for row in sorted(
                (
                    row for row in candidates
                    if row["line_index"] != 0
                    and row["threat_raw"] > 0
                    and row["id"] in selected_ids
                ),
                key=lambda row: (row["threat_score"], row["recent_rating"] or 0),
                reverse=True,
            )[:5]
        ],
        "form_watch": {
            "rising": [
                {
                    "name": row["name"],
                    "role": role_for(row["line_index"]),
                    "recent_rating": row["recent_rating"],
                    "starts_pct": row["starts_pct"],
                }
                for row in sorted(
                    (
                        row for row in candidates
                        if row["rating_trend"] == "sube"
                        and (row["recent_rating"] or 0) >= 6.9
                    ),
                    key=lambda row: row["recent_rating"] or 0,
                    reverse=True,
                )[:4]
            ],
            "falling": [
                {
                    "name": row["name"],
                    "role": role_for(row["line_index"]),
                    "recent_rating": row["recent_rating"],
                    "starts_pct": row["starts_pct"],
                }
                for row in sorted(
                    (
                        row for row in candidates
                        if row["rating_trend"] == "baja"
                        and row["recent_rating"] is not None
                        and row["recent_rating"] <= 6.9
                    ),
                    key=lambda row: row["recent_rating"] or 0,
                )[:4]
            ],
            "returning": [
                {
                    "name": row["name"],
                    "role": role_for(row["line_index"]),
                    "returning_from": row["availability"].get("returning_from"),
                    "minutes_last3": row["minutes_last3"],
                    "starts_pct": row["starts_pct"],
                }
                for row in sorted(candidates, key=lambda row: row["starts_pct"], reverse=True)
                if row["availability"].get("returning_from")
            ][:4],
        },
        "availability_alerts": availability_alerts,
        "method_note": i18n.pick(
            "XI orientativo por titularidades, minutos y valoración recientes. Los minutos suman las "
            "competiciones disponibles de la temporada y las tarjetas son de la competición "
            "seleccionada; la carga reciente usa los "
            "últimos tres partidos disponibles. La valoración reciente, la tendencia, la amenaza "
            "ofensiva y el carril se calculan sobre la muestra analizada y son orientativos. La "
            "sugerencia de descanso es una heurística, no una valoración médica. Una tarjeta o "
            "amarillas acumuladas no confirman una sanción.",
            "Indicative XI based on recent starts, minutes and ratings. Minutes add up the available "
            "competitions of the season and cards belong to the selected competition; recent load "
            "uses the last three available matches. Recent rating, trend, attacking threat and "
            "channel are calculated on the analysed sample and are indicative. The rest suggestion "
            "is a heuristic, not a medical assessment. A card or accumulated yellows do not confirm "
            "a suspension.",
        ),
    }


def _scouting_profile(
    league: str,
    season: str,
    team_id: int,
    fixtures: list[dict],
    pages: dict[int, dict],
) -> dict:
    team_name = next(
        (
            match["home"] if match["home_id"] == team_id else match["away"]
            for match in fixtures
        ),
        str(team_id),
    )
    observations = []
    for match in fixtures:
        page = pages.get(match["match_id"])
        if page:
            observations.append(_team_match_observation(match, page, team_id))
    observations.sort(key=lambda row: (row["date"], row["match_id"]))
    keys = (
        "goals_for", "goals_against", "possession", "pass_accuracy",
        "shots_for", "shots_against", "xg_for", "xg_against", "long_balls",
        "crosses", "tackles", "interceptions", "clearances", "blocks",
        "big_chances", "box_touches", "fouls", "yellow_cards",
        "red_cards", "offsides", "corners", "xg_set_play",
    )
    metrics = {
        key: _mean([row.get(key) for row in observations])
        for key in keys
    }
    def zones(key: str) -> dict[str, float]:
        if not observations:
            return {"left": 0.0, "center": 0.0, "right": 0.0}
        return {
            lane: round(
                sum(row[key][lane] for row in observations) / len(observations),
                1,
            )
            for lane in ("left", "center", "right")
        }
    formation_counts = Counter(row["formation"] for row in observations if row.get("formation"))
    formations = [
        {
            "formation": name,
            "matches": count,
            "share": round(count / max(len(observations), 1) * 100, 1),
        }
        for name, count in formation_counts.most_common(3)
    ]
    coaches = sorted({row["coach"] for row in observations if row.get("coach")})
    sample_count = len(observations)
    insights = _pattern_insights(
        observations,
        metrics,
        zones("attack_zones"),
        zones("opponent_attack_zones"),
        sample_count,
    )
    return i18n.localize_payload({
        "league": league,
        "season": season,
        "team": {"id": team_id, "name": team_name},
        "sample": {"analyzed": sample_count, "available": len(fixtures)},
        "metrics": metrics,
        "attack_zones": zones("attack_zones"),
        "opponent_attack_zones": zones("opponent_attack_zones"),
        "formations": formations,
        "coaches": coaches,
        "insights": insights,
        "momentum": _momentum_profile(fixtures, pages, team_id),
        "matches": observations,
    })


def _next_upcoming_match(all_matches: list[dict], team_id: int) -> dict | None:
    """Primer partido pendiente del equipo en el calendario, de hoy en adelante."""
    today = datetime.now(timezone.utc).date()
    upcoming = sorted(
        (
            match for match in all_matches
            if team_id in (match["home_id"], match["away_id"])
            and not match["finished"]
            and not match["started"]
            and not match.get("cancelled")
            and (_date_value(match.get("utc_time")) or _date_value(match["date"]) or date.min) >= today
        ),
        key=lambda match: (match.get("utc_time") or "", match["match_id"]),
    )
    return upcoming[0] if upcoming else None


def _marking_plan(own_lineup: dict, opponent_lineup: dict) -> list[dict]:
    """Empareja las amenazas del rival con el marcador propio más adecuado.

    La banda se invierte entre rival y propio (su izquierda la defiende nuestra
    derecha) porque ambos equipos miran en direcciones opuestas. Se elige el
    defensor o mediocentro del mismo carril con mayor actividad defensiva; si
    no hay, se recurre al mejor perfil defensivo disponible.
    """
    markers = own_lineup.get("players") or []
    plan: list[dict] = []
    for threat in opponent_lineup.get("threats") or []:
        target_flank = _FLANK_MIRROR.get(threat.get("flank") or "centro", "centro")
        preferred_roles = (
            ("Medio", "Defensa") if target_flank == "centro" else ("Defensa", "Medio")
        )
        pool = [
            player for player in markers
            if player.get("role") in preferred_roles
            and player.get("flank") == target_flank
        ]
        same_flank = bool(pool)
        if not pool:
            pool = [
                player for player in markers
                if player.get("role") in ("Defensa", "Medio")
            ]
        if not pool:
            continue
        marker = max(
            pool,
            key=lambda player: (
                player.get("defensive_index") or 0,
                player.get("starts_pct") or 0,
            ),
        )
        plan.append(
            {
                "threat": threat.get("name"),
                "threat_role": threat.get("role"),
                "threat_flank": threat.get("flank"),
                "threat_score": threat.get("threat_score"),
                "marker": marker.get("name"),
                "marker_role": marker.get("role"),
                "marker_flank": marker.get("flank"),
                "marker_defensive_index": marker.get("defensive_index"),
                "same_flank": same_flank,
            }
        )
    return plan


def match_preparation(
    league: str,
    season: str,
    team_id: int,
    limit: int = 5,
) -> dict:
    """Prepara el próximo partido del calendario y estima ambos XI."""
    all_matches = list_matches(league, season)
    next_match = _next_upcoming_match(all_matches, team_id)
    if next_match is None:
        raise LookupError(
            i18n.pick(
                "No hay un próximo partido pendiente en el calendario de esta temporada",
                "There is no upcoming match left in this season's calendar",
            )
        )
    opponent_id = next_match["away_id"] if next_match["home_id"] == team_id else next_match["home_id"]
    opponent_name = next_match["away"] if next_match["home_id"] == team_id else next_match["home"]
    own_name = next_match["home"] if next_match["home_id"] == team_id else next_match["away"]
    own_fixtures = [
        match for match in all_matches
        if match["finished"] and team_id in (match["home_id"], match["away_id"])
    ][: max(1, min(limit, 10))]
    opponent_fixtures = [
        match for match in all_matches
        if match["finished"] and opponent_id in (match["home_id"], match["away_id"])
    ][: max(1, min(limit, 10))]
    fixture_by_id = {
        match["match_id"]: match
        for match in own_fixtures + opponent_fixtures
    }
    pages: dict[int, dict] = {}
    failed_ids: set[int] = set()
    if fixture_by_id:
        with ThreadPoolExecutor(max_workers=min(5, len(fixture_by_id))) as pool:
            pending = {
                pool.submit(_match_page, match_id): match_id
                for match_id in fixture_by_id
            }
            for future in as_completed(pending):
                match_id = pending[future]
                try:
                    pages[match_id] = future.result()
                except Exception:
                    failed_ids.add(match_id)

    next_match_date = _date_value(next_match["date"])

    def recovery_gap(fixtures: list[dict]) -> int | None:
        last_date = _date_value(fixtures[0]["date"]) if fixtures else None
        return (
            (next_match_date - last_date).days
            if next_match_date and last_date
            else None
        )

    own_recovery_days = recovery_gap(own_fixtures)
    opponent_recovery_days = recovery_gap(opponent_fixtures)
    own_context, own_alerts = _team_player_context(
        team_id, league, season, next_match["date"]
    )
    opponent_context, opponent_alerts = _team_player_context(
        opponent_id, league, season, next_match["date"]
    )
    own_lineup = _lineup_candidate_rows(
        team_id,
        own_name,
        own_fixtures,
        pages,
        limit,
        sum(match_id in failed_ids for match_id in (m["match_id"] for m in own_fixtures)),
        own_context,
        own_alerts,
        own_recovery_days,
    )
    opponent_lineup = _lineup_candidate_rows(
        opponent_id,
        opponent_name,
        opponent_fixtures,
        pages,
        limit,
        sum(match_id in failed_ids for match_id in (m["match_id"] for m in opponent_fixtures)),
        opponent_context,
        opponent_alerts,
        opponent_recovery_days,
    )
    return i18n.localize_payload({
        "league": league,
        "season": season,
        "sample_limit": limit,
        "next_match": {
            "match_id": next_match["match_id"],
            "date": next_match["date"],
            "utc_time": next_match.get("utc_time"),
            "home": next_match["home"],
            "away": next_match["away"],
            "home_id": next_match["home_id"],
            "away_id": next_match["away_id"],
            "venue": "home" if next_match["home_id"] == team_id else "away",
        },
        "team": own_lineup,
        "opponent": opponent_lineup,
        "team_profile": _scouting_profile(league, season, team_id, own_fixtures, pages),
        "opponent_profile": _scouting_profile(league, season, opponent_id, opponent_fixtures, pages),
        "marking_plan": _marking_plan(own_lineup, opponent_lineup),
    })


# Grupos de plantilla de FotMob (clave -> etiqueta para mostrar, en es/en).
_SQUAD_GROUP_LABELS = {
    "keepers": ("Porteros", "Goalkeepers"),
    "defenders": ("Defensas", "Defenders"),
    "midfielders": ("Centrocampistas", "Midfielders"),
    "attackers": ("Delanteros", "Forwards"),
}


def squad_overview(league: str, season: str, team_id: int) -> dict:
    """Plantilla completa con minutos de temporada, carga, tarjetas y disponibilidad.

    Sirve para valorar de un vistazo quién acumula muchos minutos (candidato a
    descanso), quién arrastra tarjetas y quién está de baja. Los minutos suman
    las competiciones disponibles; las tarjetas son de la liga seleccionada. La
    carga es la proporción de minutos respecto al jugador con más minutos.
    """
    snapshot = _team_page(team_id)
    team_name = (snapshot.get("details") or {}).get("name") or str(team_id)
    all_matches = list_matches(league, season)
    next_match = _next_upcoming_match(all_matches, team_id)
    match_date = next_match["date"] if next_match else None
    context, alerts = _team_player_context(
        team_id, league, season, match_date or "2999-12-31"
    )
    played = sum(
        1
        for match in all_matches
        if match["finished"] and team_id in (match["home_id"], match["away_id"])
    )

    groups = []
    for group in (snapshot.get("squad") or {}).get("squad") or []:
        key = str(group.get("title") or "")
        if key == "coach":
            continue
        players = []
        for member in group.get("members") or []:
            if member.get("id") is None:
                continue
            player_id = int(member["id"])
            info = context.get(player_id, {})
            minutes = info.get("season_minutes")
            minutes = minutes if isinstance(minutes, (int, float)) else None
            appearances = int(info.get("season_appearances") or 0)
            players.append(
                {
                    "id": player_id,
                    "name": member.get("name") or i18n.pick(f"Jugador {player_id}", f"Player {player_id}"),
                    "shirt": member.get("shirtNumber"),
                    "position": member.get("positionIdsDesc"),
                    "age": member.get("age"),
                    "country": member.get("cname"),
                    "season_minutes": minutes,
                    "appearances": appearances,
                    "average_minutes": (
                        round(minutes / appearances, 1)
                        if minutes is not None and appearances
                        else 0.0
                    ),
                    "load_index": None,
                    "yellow_cards": int(info.get("yellow_cards") or 0),
                    "red_cards": int(info.get("red_cards") or 0),
                    "availability": info.get("availability")
                    or {
                        "status": "unknown",
                        "reason": None,
                        "expected_return": None,
                        "confirmed_unavailable": False,
                        "exclude_from_xi": False,
                    },
                }
            )
        players.sort(
            key=lambda row: (row["season_minutes"] is None, -(row["season_minutes"] or 0))
        )
        labels = _SQUAD_GROUP_LABELS.get(key)
        groups.append(
            {
                "key": key,
                "title": i18n.pick(*labels) if labels else key.title(),
                "players": players,
            }
        )

    max_minutes = max(
        (player["season_minutes"] or 0 for group in groups for player in group["players"]),
        default=0,
    )
    for group in groups:
        for player in group["players"]:
            player["load_index"] = (
                round(player["season_minutes"] / max_minutes * 100)
                if player["season_minutes"] is not None and max_minutes
                else None
            )

    return i18n.localize_payload({
        "league": league,
        "season": season,
        "team": {"id": team_id, "name": team_name},
        "matches_played": played,
        "next_match": (
            {
                "match_id": next_match["match_id"],
                "date": next_match["date"],
                "utc_time": next_match.get("utc_time"),
                "home": next_match["home"],
                "away": next_match["away"],
                "home_id": next_match["home_id"],
                "away_id": next_match["away_id"],
                "venue": "home" if next_match["home_id"] == team_id else "away",
            }
            if next_match
            else None
        ),
        "groups": groups,
        "availability_alerts": alerts,
        "method_note": i18n.pick(
            "Minutos de temporada sumando las competiciones disponibles; la carga es el "
            "porcentaje respecto al jugador con más minutos del equipo. Las tarjetas son de "
            "la competición seleccionada y por sí solas no confirman una sanción. La "
            "disponibilidad refleja lo publicado por FotMob y puede cambiar hasta el partido.",
            "Season minutes adding up the available competitions; load is the percentage "
            "relative to the team's most-used player. Cards belong to the selected "
            "competition and do not confirm a suspension on their own. Availability reflects "
            "what FotMob publishes and may change up to matchday.",
        ),
    })
