from groq import AsyncGroq

from app.core.cifrado import descifrar
from app.core.config import settings
from app.models.user import User


class SinClaveGroq(Exception):
    pass


def cliente_para(user: User) -> AsyncGroq:
    """El cliente de Groq con la key del propio usuario.

    Así cada uno gasta su cupo y nadie consume el del dueño del servidor. La
    GROQ_API_KEY del .env solo la usa un admin que no cargó la suya.
    """
    if user.groq_api_key:
        key = descifrar(user.groq_api_key)
        if not key:
            raise SinClaveGroq("Tu API key de Groq ya no se puede leer. Volvé a cargarla en Mi perfil.")
        return AsyncGroq(api_key=key)
    if user.is_admin and settings.GROQ_API_KEY:
        return AsyncGroq(api_key=settings.GROQ_API_KEY)
    raise SinClaveGroq(
        "Para analizar necesitás tu propia API key de Groq (es gratis). "
        "Creala en console.groq.com/keys y cargala en Mi perfil."
    )
