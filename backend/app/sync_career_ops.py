"""Sincroniza career-ops con JobAnalyzer y avisa por correo. Lo corre la tarea programada.

    python -m app.sync_career_ops
"""
import asyncio
import re

from sqlalchemy import select

from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.models import analysis, cv, profile, tracker  # noqa: F401  User referencia a estos modelos
from app.models.user import User
from app.services import aviso
from app.services.career_ops import leer_career_ops, sincronizar


def _asunto_del_correo(nota: str | None) -> str | None:
    """De las notas de career-ops, el asunto del último correo que movió el estado."""
    hallados = re.findall(r"\[gmail:[^\]]+\]\s*([^;]+)", nota or "")
    return hallados[-1].strip() if hallados else None


async def main() -> None:
    if not settings.CAREER_OPS_DB or not settings.CAREER_OPS_USER_EMAIL:
        print("Definí CAREER_OPS_DB y CAREER_OPS_USER_EMAIL en backend/.env para sincronizar.")
        return
    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.email == settings.CAREER_OPS_USER_EMAIL))).scalar_one()
        cambios = await sincronizar(db, user.id, leer_career_ops(settings.CAREER_OPS_DB))
        # Se avisa antes de guardar: si Gmail falla, no se guarda nada y la próxima corrida lo reintenta.
        for c in aviso.avisables(cambios):
            if not settings.GMAIL_REFRESH_TOKEN:
                print(f"Sin credencial de Gmail, no se avisó: {c.empresa} ({c.estado_career_ops})")
                continue
            aviso.enviar(aviso.armar(c, _asunto_del_correo(c.nota)))
            print(f"Aviso enviado: {c.empresa} ({c.estado_career_ops})")
        await db.commit()
    for c in cambios:
        print(f"#{c.career_ops_id} {c.empresa} | {c.puesto}: {c.antes or 'nueva'} -> {c.estado_career_ops}")
    print(f"{len(cambios)} cambio(s)")


if __name__ == "__main__":
    asyncio.run(main())
