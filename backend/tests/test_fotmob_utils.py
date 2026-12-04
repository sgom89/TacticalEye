"""Tests de las utilidades puras de `fotmob.py`.

Se cubren las funciones que convierten el scraping de FotMob en tipos limpios
(fechas, marcadores, números, carriles) sin tocar la red, más la caché TTL y el
emparejamiento de marcajes.
"""

from __future__ import annotations

import base64
import json
from datetime import date, timedelta

from backend import fotmob


# --- Etiquetas y competiciones ------------------------------------------------

def test_label_formatea_la_temporada():
    assert fotmob._label("2026/2027", "LaLiga") == "LaLiga · 2026/27"


def test_list_competitions_cubre_ligas_y_temporadas():
    comps = fotmob.list_competitions()
    assert len(comps) == len(fotmob.LEAGUES) * len(fotmob.SEASONS)
    assert comps[0]["current"] is True
    assert sum(c["current"] for c in comps) == len(fotmob.LEAGUES)


# --- Fechas -------------------------------------------------------------------

def test_date_value_iso():
    assert fotmob._date_value("2025-08-15T18:00:00Z") == date(2025, 8, 15)


def test_date_value_aproximada():
    assert fotmob._date_value("early August 2025") == date(2025, 8, 1)
    assert fotmob._date_value("mid August 2025") == date(2025, 8, 15)
    assert fotmob._date_value("late February 2024") == date(2024, 2, 29)  # bisiesto


def test_date_value_inexistente_o_mal_formada():
    assert fotmob._date_value(None) is None
    assert fotmob._date_value("") is None
    assert fotmob._date_value("sin fecha") is None


# --- Marcadores y números -----------------------------------------------------

def test_score_extrae_los_goles():
    assert fotmob._score("3 - 0") == (3, 0)
    assert fotmob._score("2-1") == (2, 1)
    assert fotmob._score(None) == (None, None)
    assert fotmob._score("0") == (None, None)


def test_to_number_desde_raw_o_texto():
    assert fotmob._to_number("565 (92%)", {"value": 565, "total": 616}) == 565.0
    assert fotmob._to_number("57%", None) == 57.0
    assert fotmob._to_number(-3.456, None) == -3.46
    assert fotmob._to_number("", None) is None
    assert fotmob._to_number("abc", None) is None


def test_percent_from_text():
    assert fotmob._percent_from_text("57%") == 57.0
    assert fotmob._percent_from_text("57.5 %") == 57.5
    assert fotmob._percent_from_text("") is None
    assert fotmob._percent_from_text("sin porcentaje") is None


def test_mean_ignora_los_nulos():
    assert fotmob._mean([1, 2, None, 3]) == 2.0
    assert fotmob._mean([None]) is None
    assert fotmob._mean([]) is None


def test_zone_percent_normaliza_a_100():
    assert fotmob._zone_percent({"left": 1, "center": 1, "right": 2}) == {
        "left": 25.0,
        "center": 25.0,
        "right": 50.0,
    }
    assert fotmob._zone_percent(None) == {"left": 0.0, "center": 0.0, "right": 0.0}


# --- Carriles -----------------------------------------------------------------

def test_flank_segun_la_altura():
    assert fotmob._flank(0.3) == "izquierda"
    assert fotmob._flank(0.5) == "centro"
    assert fotmob._flank(0.7) == "derecha"
    assert fotmob._flank(None) == "centro"


# --- Caché TTL ----------------------------------------------------------------

def test_ttl_cache_reutiliza_dentro_del_tiempo():
    calls = {"n": 0}

    @fotmob._ttl_cache(maxsize=8, ttl=60)
    def f(x: int) -> int:
        calls["n"] += 1
        return x * 2

    assert f(2) == 4
    assert f(2) == 4
    assert calls["n"] == 1
    assert f(3) == 6
    assert calls["n"] == 2


def test_ttl_cache_caduca_con_ttl_cero():
    calls = {"n": 0}

    @fotmob._ttl_cache(maxsize=8, ttl=0)
    def f(x: int) -> int:
        calls["n"] += 1
        return x

    f(1)
    f(1)
    assert calls["n"] == 2


def test_ttl_cache_respeta_el_tamano_maximo():
    calls = {"n": 0}

    @fotmob._ttl_cache(maxsize=2, ttl=60)
    def f(x: int) -> int:
        calls["n"] += 1
        return x

    f(1)
    f(2)
    f(3)  # expulsa la entrada más antigua (1)
    f(1)  # obliga a recalcular
    assert calls["n"] == 4


def test_ttl_cache_sirve_dato_caducado_si_falla(tmp_path, monkeypatch):
    monkeypatch.setattr(fotmob, "_CACHE_ROOT", tmp_path)
    monkeypatch.setattr(fotmob, "_CACHE_DISABLED", False)
    calls = {"n": 0}

    @fotmob._ttl_cache(maxsize=8, ttl=0, persist=True)
    def f(x: int) -> dict:
        calls["n"] += 1
        if calls["n"] > 1:
            raise fotmob.FotMobError("FotMob caído")
        return {"x": x}

    assert f(7) == {"x": 7}
    # ttl=0 => caducado y el refresco falla: se devuelve el último dato conocido.
    assert f(7) == {"x": 7}
    assert calls["n"] == 2


def test_ttl_cache_persiste_en_disco_entre_instancias(tmp_path, monkeypatch):
    monkeypatch.setattr(fotmob, "_CACHE_ROOT", tmp_path)
    monkeypatch.setattr(fotmob, "_CACHE_DISABLED", False)
    calls = {"n": 0}

    def underlying(x: int) -> dict:
        calls["n"] += 1
        return {"x": x, "n": calls["n"]}

    first = fotmob._ttl_cache(maxsize=8, ttl=60, persist=True)(underlying)
    assert first(5) == {"x": 5, "n": 1}

    # Instancia nueva (memoria vacía) con el mismo nombre: lee del disco.
    second = fotmob._ttl_cache(maxsize=8, ttl=60, persist=True)(underlying)
    assert second(5) == {"x": 5, "n": 1}
    assert calls["n"] == 1  # la función no se volvió a ejecutar


# --- Próximo partido y plan de marcajes --------------------------------------

def _iso(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat() + "T18:00:00Z"


def _day(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def test_next_upcoming_match_elige_el_mas_cercano_del_equipo():
    matches = [
        {
            "match_id": 1, "home_id": 10, "away_id": 20,
            "finished": True, "started": True, "utc_time": _iso(-10), "date": _day(-10),
        },
        {
            "match_id": 2, "home_id": 10, "away_id": 30,
            "finished": False, "started": False, "utc_time": _iso(5), "date": _day(5),
        },
        {
            "match_id": 3, "home_id": 10, "away_id": 40,
            "finished": False, "started": False, "utc_time": _iso(2), "date": _day(2),
        },
        {
            "match_id": 4, "home_id": 50, "away_id": 60,  # no es de este equipo
            "finished": False, "started": False, "utc_time": _iso(1), "date": _day(1),
        },
    ]
    result = fotmob._next_upcoming_match(matches, 10)
    assert result is not None
    assert result["match_id"] == 3


def test_marking_plan_invierte_la_banda_y_elige_defensor():
    own = {
        "players": [
            {"name": "LI", "role": "Defensa", "flank": "izquierda", "defensive_index": 5, "starts_pct": 90},
            {"name": "LD", "role": "Defensa", "flank": "derecha", "defensive_index": 9, "starts_pct": 80},
        ]
    }
    opponent = {
        "threats": [
            {"name": "Extremo rival", "role": "Delantero", "flank": "izquierda", "threat_score": 8},
        ]
    }
    plan = fotmob._marking_plan(own, opponent)
    assert len(plan) == 1
    # La banda izquierda del rival la defiende nuestra derecha.
    assert plan[0]["threat_flank"] == "izquierda"
    assert plan[0]["marker_flank"] == "derecha"
    assert plan[0]["marker"] == "LD"
    assert plan[0]["same_flank"] is True


def test_marking_plan_por_el_centro_prefiere_medio_con_mas_indice():
    own = {
        "players": [
            {"name": "MC", "role": "Medio", "flank": "centro", "defensive_index": 7, "starts_pct": 70},
            {"name": "DF", "role": "Defensa", "flank": "centro", "defensive_index": 3, "starts_pct": 95},
        ]
    }
    opponent = {
        "threats": [{"name": "Mediapunta", "role": "Medio", "flank": "centro", "threat_score": 6}]
    }
    plan = fotmob._marking_plan(own, opponent)
    assert plan[0]["marker"] == "MC"


# --- Firma de las llamadas a la API interna (x-mas) --------------------------

def test_xmas_header_firma_la_ruta_con_su_query(monkeypatch):
    monkeypatch.setattr(fotmob.time, "time", lambda: 1700000000.0)
    token = fotmob._xmas_header("https://www.fotmob.com/api/data/heatmap/match/1/heatmaps?x=1")
    data = json.loads(base64.b64decode(token))
    assert data["body"]["url"] == "/api/data/heatmap/match/1/heatmaps?x=1"
    assert data["body"]["code"] == 1700000000000
    assert data["body"]["foo"] == fotmob._XMAS_FOO
    assert data["signature"] == "432B48052690CC449D0D9A718ABBB9CD"


def test_xmas_header_reproduce_una_firma_real_de_fotmob(monkeypatch):
    # Token real observado en la web de FotMob para /api/data/matchOdds.
    monkeypatch.setattr(fotmob.time, "time", lambda: 1796400351.137)
    token = fotmob._xmas_header("https://www.fotmob.com/api/data/matchOdds?matchId=5795525")
    data = json.loads(base64.b64decode(token))
    assert data["body"]["code"] == 1796400351137
    assert data["signature"] == "7A5631D228E681B251C2541AF82C3BF9"


# --- Bloque de clasificación --------------------------------------------------

def test_stats_block_localiza_la_tabla():
    page = {"table": [{"data": {"table": {"all": [{"name": "Equipo"}]}}}]}
    assert fotmob._stats_block(page) == [{"name": "Equipo"}]
    assert fotmob._stats_block({}) == []
