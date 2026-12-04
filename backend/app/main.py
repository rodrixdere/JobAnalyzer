from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import SQLAlchemyError

import groq

from app.core.config import settings
from app.api import profile, analysis, auth, admin, tracker, history, cvs
from app.models.user import User
from app.models.profile import UserProfile
from app.models.cv import Cv
from app.models.analysis import Analysis
from app.models.tracker import JobApplication
from app.services.groq_client import SinClaveGroq

# El copiloto de entrevistas es local y no está en el repo: si sus archivos no
# existen, la app levanta igual, sin esa sección.
try:
    from app.api import copilot
except ImportError:
    copilot = None

# backend/app/main.py -> backend/app -> backend -> raíz del repo
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"

app = FastAPI(title="Job Offer Analyzer", version="1.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Todo el API cuelga de /api, que es lo que el frontend ya usa como BASE_URL.
# Así el mismo origen sirve la app y el API, sin CORS ni proxy en producción.
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(profile.router, prefix="/api/profile", tags=["profile"])
app.include_router(cvs.router, prefix="/api/cvs", tags=["cvs"])
app.include_router(analysis.router, prefix="/api/analysis", tags=["analysis"])
app.include_router(tracker.router, prefix="/api/tracker", tags=["tracker"])
app.include_router(history.router, prefix="/api/history", tags=["history"])
if copilot:
    app.include_router(copilot.router, prefix="/api/copilot", tags=["copilot"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])


# Cada usuario analiza con su propia key de Groq, así que estos dos errores son
# del usuario y no del servidor: se le dice qué hacer en vez de un 500.
@app.exception_handler(SinClaveGroq)
async def sin_clave_groq(request: Request, exc: SinClaveGroq):
    return JSONResponse({"detail": str(exc)}, status_code=400)


@app.exception_handler(groq.AuthenticationError)
async def clave_groq_invalida(request: Request, exc: Exception):
    return JSONResponse(
        {"detail": "Groq rechazó tu API key. Revisala o cargá una nueva en Mi perfil."},
        status_code=400,
    )


# Sin esto, un fallo de base llega al front como un 500 sin cuerpo JSON y el
# usuario ve "Error desconocido" en vez de enterarse de qué pasó.
#
# Con SQLite el caso típico ya no es "la base no responde" sino el archivo
# bloqueado o sin permisos, que igual sube como SQLAlchemyError.
@app.exception_handler(SQLAlchemyError)
async def db_unavailable(request: Request, exc: Exception):
    return JSONResponse(
        {
            "detail": "No se pudo leer la base de datos. Revisá que exista "
                      "backend/data/jobanalyzer.db y que ningún otro proceso "
                      "la tenga tomada."
        },
        status_code=503,
    )


@app.get("/api/health")
async def health():
    return {"status": "ok"}


# Un 404 de API tiene que ser JSON, no el index.html del SPA.
@app.get("/api/{rest:path}", include_in_schema=False)
async def api_not_found(rest: str):
    return JSONResponse({"detail": "Not Found"}, status_code=404)


if FRONTEND_DIST.is_dir():
    # El mount explota si la carpeta no existe, y no existe hasta el primer build.
    if (FRONTEND_DIST / "assets").is_dir():
        app.mount(
            "/assets",
            StaticFiles(directory=FRONTEND_DIST / "assets"),
            name="assets",
        )

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        """Archivos del build si existen; si no, index.html para que enrute React Router."""
        candidate = (FRONTEND_DIST / full_path).resolve()
        if (
            full_path
            and FRONTEND_DIST in candidate.parents
            and candidate.is_file()
        ):
            # El service worker no se cachea nunca: es lo que destraba las actualizaciones.
            if candidate.name == "sw.js":
                return FileResponse(candidate, headers={"Cache-Control": "no-cache"})
            return FileResponse(candidate)

        index = FRONTEND_DIST / "index.html"
        if index.is_file():
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
        return JSONResponse({"detail": "Frontend no compilado"}, status_code=404)
