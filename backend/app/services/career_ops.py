"""Trae las postulaciones de career-ops al tracker de JobAnalyzer.

career-ops es la fuente de verdad: acá solo se lee su applications.db y se
copia empresa, puesto, fecha y estado. Nunca se escribe del otro lado.
"""
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tracker import JobApplication

# Estados de career-ops (templates/states.yml) a los de JobAnalyzer.
# None = no es una postulación todavía (descartada o salteada), no se importa.
ESTADOS = {
    "evaluated": "Inbox",
    "speculative": "Inbox",
    "applied": "Applied",
    "responded": "Applied",
    "assessment": "Interview",
    "interview": "Interview",
    "offer": "Offered",
    "hired": "Accepted",
    "rejected": "Rejected",
    "discarded": None,
    "skip": None,
}


@dataclass
class Cambio:
    career_ops_id: int
    empresa: str
    puesto: str
    estado_career_ops: str
    antes: str | None  # estado anterior de career-ops; None si es nueva
    ahora: str  # estado nuevo en JobAnalyzer
    nota: str | None = None  # notas de career-ops: ahí queda el asunto del correo que lo movió


def leer_career_ops(ruta: str) -> list[dict]:
    """Filas del tracker de career-ops. Abre la base en solo lectura."""
    if not Path(ruta).exists():
        return []
    uri = Path(ruta).resolve().as_uri() + "?mode=ro"
    with sqlite3.connect(uri, uri=True) as con:
        con.row_factory = sqlite3.Row
        return [dict(f) for f in con.execute("SELECT id, date, company, role, status, notes FROM applications")]


def _fecha(texto: str) -> date | None:
    try:
        return date.fromisoformat(texto.strip()[:10])
    except ValueError:
        return None


async def sincronizar(db: AsyncSession, user_id: uuid.UUID, filas: list[dict]) -> list[Cambio]:
    """Crea o actualiza una postulación por fila y devuelve lo que cambió de estado."""
    existentes = {
        a.career_ops_id: a
        for a in (await db.execute(
            select(JobApplication).where(
                JobApplication.user_id == user_id,
                JobApplication.career_ops_id.is_not(None),
            )
        )).scalars()
    }
    cambios = []
    for fila in filas:
        estado_co = fila["status"].strip()
        estado = ESTADOS.get(estado_co.lower())
        app = existentes.get(fila["id"])
        if estado is None:
            continue
        if app is None:
            app = JobApplication(
                id=uuid.uuid4(), user_id=user_id, career_ops_id=fila["id"],
                career_ops_status=estado_co, job_title=fila["role"], company=fila["company"],
                status=estado, date_applied=_fecha(fila["date"]), keywords=[],
                notes=fila["notes"] or None,
            )
            db.add(app)
            cambios.append(Cambio(fila["id"], fila["company"], fila["role"], estado_co, None, estado, fila["notes"] or None))
        elif app.career_ops_status != estado_co:
            cambios.append(Cambio(fila["id"], fila["company"], fila["role"], estado_co, app.career_ops_status, estado, fila["notes"] or None))
            app.career_ops_status = estado_co
            app.status = estado
            app.notes = fila["notes"] or app.notes
    await db.flush()
    return cambios
