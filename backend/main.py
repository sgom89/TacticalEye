"""TacticalEye — API (FastAPI).

Endpoints:
    GET /api/health
    GET /api/competitions
    GET /api/teams?competition_id=&season_id=
    GET /api/matches?competition_id=&season_id=&team=
    GET /api/analysis?competition_id=&season_id=&match_id=

Temporada actual (FotMob):
    GET /api/fotmob/competitions
    GET /api/fotmob/table?league=&season=
    GET /api/fotmob/matches?league=&season=&team_id=
    GET /api/fotmob/match?match_id=
    GET /api/fotmob/team-patterns?league=&season=&team_id=&limit=
    GET /api/fotmob/match-preparation?league=&season=&team_id=&limit=
    GET /api/fotmob/squad-overview?league=&season=&team_id=

Inteligencia artificial (Ollama local):
    GET  /api/ai/status
    POST /api/fotmob/match-plan
    POST /api/fotmob/match-plan/stream   (SSE: emite el texto en vivo)
"""

from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import parse_qs

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import ai, analytics, data, fotmob, i18n

app = FastAPI(title="TacticalEye API", version="0.1.0")


class LanguageMiddleware:
    """Fija el idioma de la petición (parámetro `lang`: es|en) antes de atenderla."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] == "http":
            query = parse_qs(scope.get("query_string", b"").decode("latin-1"))
            i18n.set_lang((query.get("lang") or [None])[0])
        await self.app(scope, receive, send)


app.add_middleware(LanguageMiddleware)

# El frontend de desarrollo vive en otro puerto (Vite). Orígenes configurables por env.
_origins = os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in _origins.split(",") if origin.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(fotmob.FotMobError)
def _fotmob_error_handler(_: Request, error: fotmob.FotMobError) -> JSONResponse:
    """El scraping de FotMob no es oficial: devuelve 503 con un mensaje entendible."""
    return JSONResponse(status_code=503, content={"detail": str(error)})


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/competitions")
def competitions() -> list[dict]:
    return data.list_competitions()


@app.get("/api/teams")
def teams(competition_id: int, season_id: int) -> list[str]:
    return data.list_teams(competition_id, season_id)


@app.get("/api/matches")
def matches(
    competition_id: int,
    season_id: int,
    team: str | None = Query(default=None),
) -> list[dict]:
    return data.list_matches(competition_id, season_id, team)


@app.get("/api/analysis")
def analysis(competition_id: int, season_id: int, match_id: int) -> dict:
    row = data.get_match_row(competition_id, season_id, match_id)
    if row is None:
        raise HTTPException(
            status_code=404,
            detail=i18n.pick("Partido no encontrado", "Match not found"),
        )

    events = data.get_events(match_id)
    nicknames = data.nickname_map(data.get_lineups(match_id))
    match = {
        "match_id": match_id,
        "home": str(row["home_team"]),
        "away": str(row["away_team"]),
        "date": str(row["match_date"]),
        "competition": f'{row["competition"]} · {row["season"]}',
        "home_score": None if pd.isna(row["home_score"]) else int(row["home_score"]),
        "away_score": None if pd.isna(row["away_score"]) else int(row["away_score"]),
    }
    return analytics.build_insights(match, events, nicknames)


@app.get("/api/fotmob/competitions")
def fotmob_competitions() -> list[dict]:
    return fotmob.list_competitions()


@app.get("/api/fotmob/table")
def fotmob_table(league: str, season: str) -> dict:
    return fotmob.table(league, season)


@app.get("/api/fotmob/matches")
def fotmob_matches(
    league: str,
    season: str,
    team_id: int | None = Query(default=None),
) -> list[dict]:
    return fotmob.list_matches(league, season, team_id)


@app.get("/api/fotmob/match")
def fotmob_match(match_id: int) -> dict:
    return fotmob.match_details(match_id)


@app.get("/api/fotmob/team-patterns")
def fotmob_team_patterns(
    league: str,
    season: str,
    team_id: int,
    limit: int = Query(default=10, ge=1, le=20),
) -> dict:
    return fotmob.team_patterns(league, season, team_id, limit)


@app.get("/api/fotmob/match-preparation")
def fotmob_match_preparation(
    league: str,
    season: str,
    team_id: int,
    limit: int = Query(default=5, ge=1, le=10),
) -> dict:
    table = fotmob.table(league, season)
    team_ids = {row["team_id"] for row in table["teams"]}
    if team_id not in team_ids:
        raise HTTPException(
            status_code=404,
            detail=i18n.pick(
                "Equipo no encontrado en la competición",
                "Team not found in the competition",
            ),
        )
    try:
        return fotmob.match_preparation(league, season, team_id, limit)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get("/api/fotmob/squad-overview")
def fotmob_squad_overview(league: str, season: str, team_id: int) -> dict:
    table = fotmob.table(league, season)
    team_ids = {row["team_id"] for row in table["teams"]}
    if team_id not in team_ids:
        raise HTTPException(
            status_code=404,
            detail=i18n.pick(
                "Equipo no encontrado en la competición",
                "Team not found in the competition",
            ),
        )
    return fotmob.squad_overview(league, season, team_id)


class MatchPlanRequest(BaseModel):
    league: str
    season: str
    team_id: int
    limit: int = Field(default=10, ge=1, le=10)
    force: bool = False


@app.get("/api/ai/status")
def ai_status() -> dict:
    """Estado del servicio de IA local (Ollama) y modelos instalados."""
    return ai.status()


def _match_preparation_from_request(request: MatchPlanRequest) -> dict:
    """Valida el equipo y calcula el informe determinista previo al plan de IA."""
    table = fotmob.table(request.league, request.season)
    team_ids = {row["team_id"] for row in table["teams"]}
    if request.team_id not in team_ids:
        raise HTTPException(
            status_code=404,
            detail=i18n.pick(
                "Equipo no encontrado en la competición",
                "Team not found in the competition",
            ),
        )
    try:
        return fotmob.match_preparation(
            request.league, request.season, request.team_id, request.limit
        )
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.post("/api/fotmob/match-plan")
def fotmob_match_plan(request: MatchPlanRequest) -> dict:
    """Plan de partido redactado por IA a partir de los datos deterministas."""
    preparation = _match_preparation_from_request(request)
    try:
        return ai.generate_match_plan(preparation, force=request.force)
    except ai.AiUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except ai.AiError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error


@app.post("/api/fotmob/match-plan/stream")
def fotmob_match_plan_stream(request: MatchPlanRequest) -> StreamingResponse:
    """Como /match-plan, pero emite el texto por trozos (SSE) para verlo en vivo."""
    preparation = _match_preparation_from_request(request)
    return StreamingResponse(
        ai.stream_match_plan(preparation, force=request.force),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# Sirve el frontend construido (`npm run build`) si existe, para despliegue local.
# Se monta al final: las rutas /api registradas antes tienen prioridad.
_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _dist.is_dir():
    app.mount("/", StaticFiles(directory=str(_dist), html=True), name="frontend")
