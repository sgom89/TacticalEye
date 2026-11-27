"""Punto de entrada para Vercel (runtime Python).

Vercel detecta este archivo en la raíz y expone su variable ``app`` como la
función ASGI que atiende todas las rutas. La app real vive en ``backend/main.py``
y ya sirve tanto la API (``/api/...``) como el frontend construido
(``frontend/dist``) en la raíz.
"""

from backend.main import app  # noqa: F401
