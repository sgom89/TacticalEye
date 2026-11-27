# TacticalEye — Frontend

Interfaz de TacticalEye: **React 19 + TypeScript + Vite + Tailwind CSS**.

La documentación general del proyecto (arquitectura, backend, IA y puesta en marcha completa) está en el [README de la raíz](../README.md).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en http://localhost:5173 |
| `npm run build` | Comprueba tipos (`tsc -b`) y genera `dist/` |
| `npm run preview` | Sirve localmente el `dist/` ya construido |
| `npm run lint` | Linter (**oxlint**) |
| `npm test` | Ejecuta los tests una vez (**vitest** + Testing Library + jsdom) |
| `npm run test:watch` | Tests en modo vigilancia |

## Conexión con el backend

`vite.config.ts` redirige `/api` a `http://127.0.0.1:8000`, así que en desarrollo no hay que configurar nada más: arranca el backend y luego `npm run dev`.

## Organización de `src/`

| Fichero | Responsabilidad |
| --- | --- |
| `App.tsx` | Cabecera, selector de modos y vista histórica |
| `api.ts` | Cliente HTTP y parser de eventos SSE (plan de IA en vivo) |
| `types.ts` | Tipos compartidos con la API |
| `urlState.ts` | Estado de la vista guardado en la URL |
| `collapse.tsx` | Controles globales «Expandir todo» / «Colapsar todo» |
| `theme.tsx` | Tema claro / oscuro / sistema |
| `components/` | Paneles, gráficos y piezas reutilizables |

Dentro de `components/`: `SeasonPanel` y `MatchDetail` (temporada actual), `CoachModePanel` con `TeamPatterns`, `MatchPreparationPanel`, `SquadPanel` y `MatchPlanPanel` (modo entrenador) y `TeamPanel` (análisis histórico). Los gráficos de campo son `Formation`, `ShotMap`, `HeatMap`, `MomentumChart` y `PitchSVG`; `Collapsible`, `ErrorNote` y `Skeleton` son piezas reutilizables.
