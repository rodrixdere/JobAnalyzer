"""Cifrado de las API keys que cargan los usuarios.

La clave de Fernet sale de SECRET_KEY, así que no hay otra variable que
configurar. Ojo: cambiar SECRET_KEY deja ilegibles las keys guardadas y cada
usuario tiene que volver a cargar la suya.
"""
import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

_fernet = Fernet(base64.urlsafe_b64encode(hashlib.sha256(settings.SECRET_KEY.encode()).digest()))


def cifrar(texto: str) -> str:
    return _fernet.encrypt(texto.encode()).decode()


def descifrar(cifrado: str) -> str | None:
    """None si no se puede leer, por ejemplo si cambió SECRET_KEY."""
    try:
        return _fernet.decrypt(cifrado.encode()).decode()
    except InvalidToken:
        return None
