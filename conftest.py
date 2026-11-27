"""Configuración compartida de pytest.

Su presencia en la raíz hace que pytest añada el directorio del proyecto a
`sys.path`, de modo que los tests pueden importar el paquete `backend` sin
importar desde qué carpeta se invoque pytest.
"""
