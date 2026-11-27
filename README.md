# TacticalEye

Análisis táctico de fútbol con datos reales y un analista de IA que corre en local.

TacticalEye reúne la **temporada en curso** (clasificación, fichas de partido, tendencias de equipo y plantilla) junto al **análisis histórico por eventos**, y añade un **plan de partido redactado por IA** a partir de esos datos. La IA se ejecuta con **Ollama** en tu propia máquina: nada sale a servicios externos.

## Principio de diseño

> **El motor determinista calcula todo; la IA solo narra.**

Los datos y las métricas los obtienen y calculan `fotmob.py` y `analytics.py`. La capa `ai.py` únicamente **redacta** un plan de partido con esos hechos, con instrucciones estrictas de no inventar cifras, jugadores ni resultados. Este invariante está protegido con tests para que nadie meta cálculo dentro de la narración.

## Modos de la interfaz

| Modo | Fuente | Qué ofrece |
| --- | --- | --- |
| **Temporada actual** | FotMob | Clasificación y ficha de partido: mapa de tiros con xG, alineaciones y formación, mapas de calor por jugador, datos físicos, momentum e informe individual |
| **Modo entrenador** | FotMob | Preparación del próximo partido: tendencias de los últimos partidos, plantilla (bajas, carga y tarjetas) y plan de partido con IA |
| **Análisis histórico** | StatsBomb Open Data | Análisis por eventos hasta 2023/24: formación, tiros, goles y xG por equipo, reparto por carriles y mapa de posiciones medias |

El estado de la vista (modo, liga, temporada, equipo y partido) se guarda en la URL, así que puedes recargar o compartir el enlace sin perder el contexto.

## Puesta en marcha

Requisitos: **Python 3.12**, **Node 22** y, solo para el plan de IA, **Ollama**.

### 1. Backend

```bash
python -m venv .venv
.venv\Scripts\activate                 # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

Ejecútalo desde la raíz del proyecto (los módulos usan imports relativos). Comprueba que responde en http://127.0.0.1:8000/api/health

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Abre http://localhost:5173. Vite redirige las peticiones `/api` al backend del puerto 8000.

### 3. IA local (Ollama)

```bash
ollama pull qwen3:latest
ollama serve
```

El panel «Plan de partido con IA» avisa en la propia interfaz si Ollama o el modelo no están disponibles. **Sin Ollama, todo lo demás sigue funcionando.**

## Variables de entorno

| Variable | Por defecto | Para qué |
| --- | --- | --- |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Dirección del servicio de IA |
| `OLLAMA_MODEL` | `qwen3:latest` | Modelo que redacta el plan |
| `OLLAMA_TIMEOUT` | `600` | Segundos de espera por respuesta |
| `AI_PLAN_CACHE_TTL` | `21600` (6 h) | Cuánto vale un plan ya generado |
| `FOTMOB_CACHE_TTL` | `900` | Segundos de validez de la caché de FotMob |
| `FOTMOB_CACHE_DIR` | `backend/.cache` | Carpeta de la caché en disco de FotMob |
| `FOTMOB_CACHE` | `1` | Con `0`/`false`/`no`/`off` se desactiva la caché en disco |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Orígenes permitidos |

## API

### Temporada actual (FotMob)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/fotmob/competitions` | Ligas y temporadas disponibles |
| GET | `/api/fotmob/table?league=&season=` | Clasificación |
| GET | `/api/fotmob/matches?league=&season=&team_id=` | Calendario con marcadores |
| GET | `/api/fotmob/match?match_id=` | Ficha completa de un partido |
| GET | `/api/fotmob/team-patterns?league=&season=&team_id=&limit=` | Tendencias del equipo |
| GET | `/api/fotmob/match-preparation?league=&season=&team_id=&limit=` | Informe previo al partido |
| GET | `/api/fotmob/squad-overview?league=&season=&team_id=` | Plantilla y estado |

### Análisis histórico (StatsBomb)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/competitions` | Competiciones disponibles |
| GET | `/api/teams?competition_id=&season_id=` | Equipos |
| GET | `/api/matches?competition_id=&season_id=&team=` | Partidos |
| GET | `/api/analysis?competition_id=&season_id=&match_id=` | Análisis por eventos |

### Inteligencia artificial

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/ai/status` | Estado de Ollama y modelos instalados |
| POST | `/api/fotmob/match-plan` | Plan de partido (JSON) |
| POST | `/api/fotmob/match-plan/stream` | Plan de partido en vivo (SSE) |

También hay `GET /api/health`. Además, si existe `frontend/dist` (tras `npm run build`), el backend sirve el frontend construido en `/`, lo que permite desplegarlo todo con un solo proceso.

## Tests y calidad

```bash
# Backend (desde la raíz)
.venv\Scripts\python.exe -m pytest -q     # 37 tests

# Frontend
cd frontend
npm run lint                              # oxlint
npm test                                  # vitest (Testing Library + jsdom)
npm run build                             # tsc -b && vite build
```

Los tests del backend corren **sin red ni Ollama** (el modelo se sustituye por dobles), así que son aptos para CI.

## Integración continua

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) se ejecuta en cada `push` y `pull_request` y lanza dos trabajos en paralelo:

- **Backend**: instala `requirements.txt` y corre `pytest`.
- **Frontend**: `npm ci`, `npm run lint`, `npm test` y `npm run build`.

## Estructura

```
TacticalEye/
├─ backend/              API FastAPI
│  ├─ main.py            rutas HTTP y validación
│  ├─ fotmob.py          temporada actual: scraping de FotMob + caché TTL (memoria y disco)
│  ├─ data.py            StatsBomb Open Data (con caché)
│  ├─ analytics.py       motor determinista del análisis histórico
│  ├─ ai.py              capa de IA (Ollama): redacción, streaming y caché
│  └─ tests/             tests de pytest
├─ frontend/             React + TypeScript + Vite + Tailwind CSS
│  └─ src/               componentes, cliente API, estado en URL y tests (vitest)
├─ .github/workflows/    integración continua
├─ conftest.py           raíz de pytest
└─ requirements.txt
```

## Limitaciones

- **FotMob no tiene API pública estable**: se lee el JSON incrustado en sus páginas. Si cambian el sitio, los endpoints de la temporada actual devuelven **503** con un mensaje entendible.
- **StatsBomb Open Data** solo cubre ciertas competiciones y hasta 2023/24.
- El **plan de IA** requiere Ollama y el modelo instalados; sin ellos, esa sección queda deshabilitada pero el resto funciona.
- Los datos de la temporada en curso dependen de conexión a internet; el modo histórico usa datos abiertos con caché en memoria. La respuesta de FotMob se guarda además en disco (`backend/.cache`), de modo que un reinicio no obliga a volver a descargarlo; si un refresco falla, se sirve el último dato conocido en lugar de un error.
