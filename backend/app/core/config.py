from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

# app/core/config.py -> app/core -> app -> backend
BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BACKEND_DIR / "data"


def _sqlite_url(nombre: str) -> str:
    # La carpeta se crea acá y no en session.py porque alembic arma su engine
    # sin pasar por ahí, y en una copia limpia del repo data/ no existe.
    DATA_DIR.mkdir(exist_ok=True)
    return f"sqlite+aiosqlite:///{(DATA_DIR / nombre).as_posix()}"


class Settings(BaseSettings):
    # Ruta absoluta a propósito: el backend se arranca desde el .vbs de Inicio y
    # desde start.bat, y una ruta relativa dependería del directorio de trabajo.
    # Para volver a Postgres alcanza con definir DATABASE_URL en el .env.
    DATABASE_URL: str = _sqlite_url("jobanalyzer.db")
    # Base aparte para pytest, que borra filas. Si no está, cae a DATABASE_URL.
    TEST_DATABASE_URL: str | None = _sqlite_url("jobanalyzer_test.db")
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080
    # Opcional: cada usuario carga su propia key en Mi Perfil. Esta solo la usa
    # un admin que no cargó la suya.
    GROQ_API_KEY: str = ""
    # Groq da de baja modelos sin aviso: llama-3.3-70b-versatile desapareció y
    # rompió el análisis en silencio. Configurable para poder cambiarlo sin tocar código.
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    ALLOWED_ORIGINS: List[str] = ["http://localhost:5173"]
    # career-ops es la fuente de las postulaciones; esta base solo se lee.
    # Ruta a data/applications.db de career-ops; vacía, la sincronización no corre.
    CAREER_OPS_DB: str = ""
    CAREER_OPS_USER_EMAIL: str = ""
    # Credencial de Gmail para el aviso de entrevistas; la escribe local/gmail-auth.mjs de career-ops.
    GMAIL_CLIENT_ID: str = ""
    GMAIL_CLIENT_SECRET: str = ""
    GMAIL_REFRESH_TOKEN: str = ""
    AVISO_EMAIL: str = ""
    # Dirección de la app, para el link del aviso por correo.
    APP_URL: str = ""

    # extra="ignore": el .env puede traer variables de módulos locales que no
    # están en el repo (el copiloto) sin que Settings se niegue a levantar.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()