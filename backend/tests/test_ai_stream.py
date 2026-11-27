"""Tests del streaming del plan de partido y de su caché (`ai.py`).

El modelo se sustituye por dobles, así que no hace falta Ollama ni red: se
comprueba el contrato SSE (eventos «meta», «delta», «done», «error») y que el
plan solo se genera una vez para el mismo informe.
"""

from __future__ import annotations

import json

from backend import ai


def _preparation() -> dict:
    """Informe mínimo válido: todos los bloques opcionales vacíos."""
    return {
        "next_match": {"venue": "home", "utc_time": "2026-12-01T20:00:00Z", "date": "2026-12-01"},
        "team": {"team": {"name": "Nuestro"}},
        "opponent": {"team": {"name": "Rival"}},
        "team_profile": {},
        "opponent_profile": {},
    }


def _event_type(event: str) -> str:
    return event.split("\n", 1)[0].replace("event:", "").strip()


class _StreamResponse:
    """Respuesta de Ollama en modo streaming (líneas NDJSON)."""

    ok = True
    status_code = 200

    def __init__(self, lines: list[dict]):
        self._lines = [json.dumps(line) for line in lines]

    def iter_lines(self, decode_unicode: bool = False):  # noqa: ARG002 - firma de requests
        return iter(self._lines)


class _JsonResponse:
    ok = True
    status_code = 200

    def __init__(self, plan: str):
        self._plan = plan

    def json(self) -> dict:
        return {"message": {"content": self._plan}}


def _chunks(*texts: str) -> list[dict]:
    lines = [{"message": {"content": text}} for text in texts]
    lines.append({"message": {"content": ""}, "done": True})
    return lines


def test_stream_emite_meta_delta_y_done(monkeypatch):
    ai._plan_cache.clear()
    monkeypatch.setattr(ai, "_post_chat", lambda s, u, *, stream: _StreamResponse(_chunks("Hola ", "mundo")))

    events = list(ai.stream_match_plan(_preparation(), force=True))

    assert [_event_type(e) for e in events] == ["meta", "delta", "delta", "done"]
    assert "Hola " in events[1]
    assert "mundo" in events[2]
    assert '"cached": false' in events[0]


def test_stream_reutiliza_el_plan_de_la_cache(monkeypatch):
    ai._plan_cache.clear()
    calls = {"n": 0}

    def fake(system, user, *, stream):
        calls["n"] += 1
        return _StreamResponse(_chunks("Plan guardado"))

    monkeypatch.setattr(ai, "_post_chat", fake)
    preparation = _preparation()

    first = list(ai.stream_match_plan(preparation, force=True))
    assert calls["n"] == 1
    assert '"cached": true' not in first[0]

    second = list(ai.stream_match_plan(preparation))
    assert calls["n"] == 1  # no vuelve a llamar al modelo
    assert '"cached": true' in second[0]
    ai._plan_cache.clear()


def test_stream_emite_error_si_ollama_no_responde(monkeypatch):
    ai._plan_cache.clear()

    def boom(system, user, *, stream):
        raise ai.AiUnavailableError("sin ollama")

    monkeypatch.setattr(ai, "_post_chat", boom)

    events = list(ai.stream_match_plan(_preparation(), force=True))

    assert [_event_type(e) for e in events] == ["meta", "error"]
    assert "sin ollama" in events[1]


def test_generate_match_plan_cachea_el_resultado(monkeypatch):
    ai._plan_cache.clear()
    calls = {"n": 0}

    def fake(system, user, *, stream):
        calls["n"] += 1
        return _JsonResponse("Plan Z")

    monkeypatch.setattr(ai, "_post_chat", fake)
    preparation = _preparation()

    first = ai.generate_match_plan(preparation, force=True)
    assert first["plan"] == "Plan Z"
    assert first["cached"] is False

    second = ai.generate_match_plan(preparation)
    assert calls["n"] == 1
    assert second["cached"] is True
    assert second["plan"] == "Plan Z"
    ai._plan_cache.clear()
