"""Acceso a los datos abiertos de StatsBomb, con caché en memoria."""

from __future__ import annotations

from functools import lru_cache

import pandas as pd
from statsbombpy import sb

# Competiciones de selecciones (todo lo demás se considera de clubes).
INTERNATIONAL = {
    "FIFA World Cup",
    "FIFA U20 World Cup",
    "UEFA Euro",
    "UEFA Women's Euro",
    "Copa America",
    "African Cup of Nations",
    "Women's World Cup",
}


@lru_cache(maxsize=1)
def _competitions() -> pd.DataFrame:
    return sb.competitions()


@lru_cache(maxsize=256)
def _matches(competition_id: int, season_id: int) -> pd.DataFrame:
    return sb.matches(competition_id=competition_id, season_id=season_id)


_events_cache: dict[int, pd.DataFrame] = {}
_lineups_cache: dict[int, dict] = {}


def get_events(match_id: int) -> pd.DataFrame:
    """Eventos de un partido (cacheado: la descarga es lo más caro)."""
    if match_id not in _events_cache:
        _events_cache[match_id] = sb.events(match_id=match_id)
    return _events_cache[match_id]


def get_lineups(match_id: int) -> dict:
    """Alineaciones del partido, con los apodos (nickname) de los jugadores."""
    if match_id not in _lineups_cache:
        _lineups_cache[match_id] = sb.lineups(match_id=match_id)
    return _lineups_cache[match_id]


def nickname_map(lineups: dict) -> dict[str, str]:
    """Mapa player_name -> apodo (o el propio nombre si no hay apodo)."""
    out: dict[str, str] = {}
    for _, team_df in lineups.items():
        for _, p in team_df.iterrows():
            name = str(p["player_name"])
            nick = p["player_nickname"]
            out[name] = name if pd.isna(nick) else str(nick)
    return out


def _season_year(season: str) -> int:
    """Año inicial de la temporada ('2023/2024' -> 2023, '2024' -> 2024)."""
    try:
        return int(str(season)[:4])
    except ValueError:
        return 0


def list_competitions() -> list[dict]:
    """Competiciones: clubes primero, y dentro de cada grupo la temporada más reciente arriba."""
    rows = []
    for _, r in _competitions().iterrows():
        name = str(r["competition_name"])
        season = str(r["season_name"])
        rows.append(
            {
                "competition_id": int(r["competition_id"]),
                "season_id": int(r["season_id"]),
                "name": name,
                "season": season,
                "label": f"{name} · {season}",
                "type": "international" if name in INTERNATIONAL else "club",
                "year": _season_year(season),
            }
        )
    rows.sort(key=lambda r: (r["type"] != "club", -r["year"], r["name"]))
    return rows


def list_teams(competition_id: int, season_id: int) -> list[str]:
    matches = _matches(competition_id, season_id)
    teams = pd.concat([matches["home_team"], matches["away_team"]]).unique().tolist()
    return sorted(str(t) for t in teams)


def list_matches(competition_id: int, season_id: int, team: str | None = None) -> list[dict]:
    matches = _matches(competition_id, season_id).sort_values("match_date", ascending=False)
    if team:
        matches = matches[(matches["home_team"] == team) | (matches["away_team"] == team)]
    out = []
    for _, r in matches.iterrows():
        out.append(
            {
                "match_id": int(r["match_id"]),
                "date": str(r["match_date"]),
                "home": str(r["home_team"]),
                "away": str(r["away_team"]),
                "home_score": None if pd.isna(r["home_score"]) else int(r["home_score"]),
                "away_score": None if pd.isna(r["away_score"]) else int(r["away_score"]),
            }
        )
    return out


def get_match_row(competition_id: int, season_id: int, match_id: int) -> pd.Series | None:
    matches = _matches(competition_id, season_id)
    hit = matches[matches["match_id"] == match_id]
    return None if hit.empty else hit.iloc[0]
