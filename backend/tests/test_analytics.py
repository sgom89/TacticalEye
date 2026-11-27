"""Tests del motor determinista (`analytics.py`).

Regla del proyecto: el motor calcula TODO de forma determinista y la capa de IA
solo narra. Estos tests fijan ese invariante para que un cambio futuro no meta
cálculo (ni datos) dentro de la narración.
"""

from __future__ import annotations

import inspect

import pandas as pd
import pytest

from backend import analytics

# Columnas que usa el motor sobre el DataFrame de eventos de StatsBomb.
_COLS = ["type", "team", "player", "location", "tactics", "shot_outcome", "shot_statsbomb_xg"]


def _events(rows: list[dict]) -> pd.DataFrame:
    """DataFrame de eventos con las columnas que espera el motor."""
    return pd.DataFrame(rows, columns=_COLS)


# --- Formación y once inicial -------------------------------------------------

def test_extract_formation_convierte_digitos_en_guiones():
    events = _events([{"type": "Starting XI", "team": "A", "tactics": {"formation": 4231}}])
    assert analytics.extract_formation(events, "A") == "4-2-3-1"


def test_extract_formation_sin_evento_devuelve_none():
    assert analytics.extract_formation(_events([]), "A") is None


def test_starting_lineup_lee_los_nombres():
    events = _events(
        [
            {
                "type": "Starting XI",
                "team": "A",
                "tactics": {"lineup": [{"player": {"name": "Uno"}}, {"player": {"name": "Dos"}}]},
            }
        ]
    )
    assert analytics.starting_lineup(events, "A") == ["Uno", "Dos"]


def test_starting_lineup_sin_evento_devuelve_vacio():
    assert analytics.starting_lineup(_events([]), "A") == []


# --- Posiciones medias --------------------------------------------------------

def test_average_positions_calcula_media_y_aplica_apodo():
    events = _events(
        [
            {"team": "A", "player": "P1", "location": [10, 20]},
            {"team": "A", "player": "P1", "location": [30, 40]},
            {"team": "A", "player": "P2", "location": [90, 10]},
        ]
    )
    rows = analytics.average_positions(events, "A", players=["P1"], nicknames={"P1": "Uno"})
    assert rows == [{"player": "P1", "name": "Uno", "short": "Uno", "x": 20.0, "y": 30.0}]


def test_average_positions_ordena_por_x():
    events = _events(
        [
            {"team": "A", "player": "P2", "location": [90, 10]},
            {"team": "A", "player": "P1", "location": [10, 20]},
        ]
    )
    rows = analytics.average_positions(events, "A")
    assert [row["player"] for row in rows] == ["P1", "P2"]


# --- Carriles -----------------------------------------------------------------

def test_channel_summary_reparte_por_carriles():
    events = _events(
        [
            {"team": "A", "location": [85.0, 10.0]},  # izquierda
            {"team": "A", "location": [85.0, 40.0]},  # centro
            {"team": "A", "location": [85.0, 70.0]},  # derecha
        ]
    )
    share = analytics.channel_summary(events, "A")
    assert share == {"left": 0.333, "center": 0.333, "right": 0.333}
    assert sum(share.values()) == pytest.approx(1.0, abs=1e-2)


def test_channel_summary_sin_acciones_en_el_ultimo_tercio():
    events = _events([{"team": "A", "location": [10.0, 10.0]}])
    assert analytics.channel_summary(events, "A") == {"left": 0.0, "center": 0.0, "right": 0.0}


# --- Estadísticas de equipo ---------------------------------------------------

def test_team_stats_cuenta_tiros_goles_y_xg():
    events = _events(
        [
            {"type": "Shot", "team": "A", "shot_outcome": "Goal", "shot_statsbomb_xg": 0.5},
            {"type": "Shot", "team": "A", "shot_outcome": "Saved", "shot_statsbomb_xg": 0.1},
            {"type": "Shot", "team": "B", "shot_outcome": "Goal", "shot_statsbomb_xg": 0.8},
        ]
    )
    assert analytics.team_stats(events, "A") == {"shots": 2, "goals": 1, "xg": 0.6}


def test_team_stats_sin_tiros_devuelve_cero():
    assert analytics.team_stats(_events([]), "A") == {"shots": 0, "goals": 0, "xg": 0.0}


# --- Contrato completo --------------------------------------------------------

def test_build_insights_devuelve_el_contrato_de_los_dos_equipos():
    events = _events(
        [
            {
                "type": "Starting XI",
                "team": "A",
                "tactics": {"formation": 433, "lineup": [{"player": {"name": "A1"}}]},
            },
            {"type": "Pass", "team": "A", "player": "A1", "location": [90, 40]},
        ]
    )
    match = {"home": "A", "away": "B"}
    out = analytics.build_insights(match, events)

    assert out["match"] == match
    assert out["home"]["formation"] == "4-3-3"
    assert out["home"]["channel_share"] == {"left": 0.0, "center": 1.0, "right": 0.0}
    # El rival no tiene eventos: nada inventado, todo a cero.
    assert out["away"]["formation"] is None
    assert out["away"]["average_positions"] == []
    assert out["away"]["shots"] == 0


# --- Invariantes de arquitectura ---------------------------------------------

def test_el_motor_es_puro_y_no_descarga_datos():
    """`analytics.py` no conoce HTTP: solo transforma eventos ya recibidos."""
    source = inspect.getsource(analytics)
    for banned in ("requests", "urllib", "http://", "https://"):
        assert banned not in source


def test_la_capa_de_ia_recibe_datos_ya_calculados():
    """`ai.py` narra un informe; nunca importa el motor de datos."""
    from backend import ai

    source = inspect.getsource(ai)
    for banned in ("import analytics", "import fotmob", "from .analytics", "from .fotmob"):
        assert banned not in source
