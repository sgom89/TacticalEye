"""Motor analítico: funciones puras que convierten eventos en hechos.

Regla del proyecto: aquí se calcula TODO de forma determinista. La capa de IA
(fase 5) solo narrará estos resultados, nunca los calculará.
"""

from __future__ import annotations

import pandas as pd

# El campo de StatsBomb mide 120 x 80. El último tercio empieza en x = 80.
FINAL_THIRD_X = 80.0
CHANNEL_EDGES = {"left": (0.0, 80 / 3), "center": (80 / 3, 160 / 3), "right": (160 / 3, 80.0)}


def _events_with_xy(events: pd.DataFrame, team_name: str) -> pd.DataFrame:
    """Eventos del equipo que tienen localización, con x/y ya desglosados."""
    ev = events[events["team"] == team_name].copy()
    ev = ev[ev["location"].notna()]
    ev["x"] = ev["location"].apply(lambda loc: float(loc[0]))
    ev["y"] = ev["location"].apply(lambda loc: float(loc[1]))
    return ev


def starting_lineup(events: pd.DataFrame, team_name: str) -> list[str]:
    """Nombres de los 11 titulares, del evento 'Starting XI'."""
    si = events[(events["type"] == "Starting XI") & (events["team"] == team_name)]
    if si.empty:
        return []
    return [p["player"]["name"] for p in si.iloc[0]["tactics"].get("lineup", [])]


def extract_formation(events: pd.DataFrame, team_name: str) -> str | None:
    """Formación del equipo, leída del evento 'Starting XI' (4231 -> 4-2-3-1)."""
    si = events[(events["type"] == "Starting XI") & (events["team"] == team_name)]
    if si.empty:
        return None
    raw = si.iloc[0]["tactics"].get("formation")
    return "-".join(str(raw)) if raw is not None else None


def average_positions(
    events: pd.DataFrame,
    team_name: str,
    players: list[str] | None = None,
    nicknames: dict[str, str] | None = None,
) -> list[dict]:
    """Posición media de cada jugador = media (x, y) de sus acciones.

    Si se pasa `players`, se limita a esos jugadores (p. ej. los 11 titulares),
    para que el mapa cuadre con la formación.

    `nicknames` mapea nombre completo -> apodo; se usa para mostrar el nombre
    corto correcto (p. ej. "Lamine Yamal" en vez de "Lamine Yamal Nasraoui Ebana").
    """
    ev = _events_with_xy(events, team_name)
    ev = ev[ev["player"].notna()]
    if players is not None:
        ev = ev[ev["player"].isin(players)]
    grouped = ev.groupby("player")[["x", "y"]].mean().reset_index()
    grouped = grouped.sort_values("x")
    rows = []
    for _, row in grouped.iterrows():
        full = str(row["player"])
        label = (nicknames or {}).get(full, full)
        rows.append(
            {
                "player": full,
                "name": label,
                "short": label,
                "x": round(float(row["x"]), 1),
                "y": round(float(row["y"]), 1),
            }
        )
    return rows


def channel_summary(events: pd.DataFrame, team_name: str) -> dict[str, float]:
    """Reparto de acciones ofensivas (último tercio) por carril izq/centro/dcha."""
    ev = _events_with_xy(events, team_name)
    final_third = ev[ev["x"] >= FINAL_THIRD_X]
    if final_third.empty:
        return {"left": 0.0, "center": 0.0, "right": 0.0}

    def channel(y: float) -> str:
        for name, (lo, hi) in CHANNEL_EDGES.items():
            if lo <= y < hi:
                return name
        return "right"

    shares = final_third["y"].apply(channel).value_counts(normalize=True)
    return {c: round(float(shares.get(c, 0.0)), 3) for c in ("left", "center", "right")}


def team_stats(events: pd.DataFrame, team_name: str) -> dict:
    """Tiros, goles y xG del equipo."""
    shots = events[(events["type"] == "Shot") & (events["team"] == team_name)]
    if shots.empty:
        return {"shots": 0, "goals": 0, "xg": 0.0}
    goals = int((shots["shot_outcome"] == "Goal").sum())
    xg = float(shots["shot_statsbomb_xg"].sum())
    return {"shots": int(len(shots)), "goals": goals, "xg": round(xg, 2)}


def build_team_insights(
    events: pd.DataFrame, team_name: str, nicknames: dict[str, str] | None = None
) -> dict:
    """Todos los hechos de un equipo, listos para el dashboard y para la IA."""
    return {
        "team": team_name,
        "formation": extract_formation(events, team_name),
        "average_positions": average_positions(
            events,
            team_name,
            players=starting_lineup(events, team_name),
            nicknames=nicknames,
        ),
        "channel_share": channel_summary(events, team_name),
        **team_stats(events, team_name),
    }


def build_insights(
    match: dict, events: pd.DataFrame, nicknames: dict[str, str] | None = None
) -> dict:
    """Contrato de datos completo de un partido."""
    return {
        "match": match,
        "home": build_team_insights(events, match["home"], nicknames),
        "away": build_team_insights(events, match["away"], nicknames),
    }
