"""Internacionalización (es/en) de los textos que genera el backend.

El español es el idioma fuente. El idioma activo vive en una variable de
contexto que fija el middleware a partir del parámetro `lang` de la petición,
de modo que cualquier función puede traducir sin arrastrar el idioma por todas
las firmas. `pick()` traduce textos completos y `localize_payload()` traduce los
valores cerrados (roles, carriles, tendencias, motivos de baja…) del contrato de
datos que consume el frontend.
"""

from __future__ import annotations

import contextvars

_LANG: contextvars.ContextVar[str] = contextvars.ContextVar("te_lang", default="es")


def set_lang(lang: str | None) -> None:
    """Fija el idioma activo ('es' o 'en') para la petición en curso."""
    _LANG.set("en" if str(lang or "").lower().startswith("en") else "es")


def current_lang() -> str:
    return _LANG.get()


def pick(es: str, en: str) -> str:
    """Devuelve el texto inglés si el idioma activo es 'en'; si no, el español."""
    return en if _LANG.get() == "en" else es


# Valores cerrados que el backend envía y el frontend muestra tal cual. Se
# traducen por nombre de campo para desambiguar cadenas idénticas con
# significados distintos (p. ej. «Defensa» como rol y como grupo de estadísticas).
_ROLE = {
    "Portero": "Goalkeeper",
    "Defensa": "Defender",
    "Medio": "Midfielder",
    "Delantero": "Forward",
    "Ataque": "Forward",
}
_FLANK = {"izquierda": "left", "centro": "centre", "derecha": "right"}
_TREND = {
    "sube": "rising",
    "baja": "falling",
    "estable": "stable",
    "sin muestra": "no sample",
}
_REASON = {"lesión": "injury", "suspensión": "suspension"}
_CONFIDENCE = {"alta": "high", "media": "medium", "baja": "low"}
_STAT_GROUP = {"Ataque": "Attack", "Defensa": "Defense", "Duelos": "Duels"}

_FIELD_MAPS: dict[str, dict[str, str]] = {
    "role": _ROLE,
    "threat_role": _ROLE,
    "marker_role": _ROLE,
    "flank": _FLANK,
    "threat_flank": _FLANK,
    "marker_flank": _FLANK,
    "rating_trend": _TREND,
    "reason": _REASON,
    "returning_from": _REASON,
    "confidence": _CONFIDENCE,
    "group": _STAT_GROUP,
}


def localize_payload(value):
    """Traduce recursivamente los valores cerrados del contrato de datos."""
    if _LANG.get() == "es":
        return value
    if isinstance(value, dict):
        out = {}
        for key, item in value.items():
            mapping = _FIELD_MAPS.get(key)
            if mapping is not None and isinstance(item, str):
                out[key] = mapping.get(item, item)
            else:
                out[key] = localize_payload(item)
        return out
    if isinstance(value, list):
        return [localize_payload(item) for item in value]
    return value
