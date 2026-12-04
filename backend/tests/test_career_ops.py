import sqlite3

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tracker import JobApplication
from app.models.user import User
from app.services.career_ops import leer_career_ops, sincronizar


def _tracker(ruta, filas):
    with sqlite3.connect(ruta) as con:
        con.execute("CREATE TABLE IF NOT EXISTS applications (id INTEGER PRIMARY KEY, date TEXT, company TEXT, role TEXT, status TEXT, notes TEXT)")
        con.execute("DELETE FROM applications")
        con.executemany("INSERT INTO applications VALUES (?,?,?,?,?,?)", filas)


async def _de_career_ops(db, user):
    res = await db.execute(select(JobApplication).where(
        JobApplication.user_id == user.id, JobApplication.career_ops_id.is_not(None)))
    return {a.career_ops_id: a for a in res.scalars()}


async def test_sincroniza_altas_cambios_y_descartes(db: AsyncSession, test_user: User, tmp_path):
    ruta = tmp_path / "applications.db"
    _tracker(ruta, [
        (1, "2026-11-20", "HPE", "Software Engineer Junior", "Applied", ""),
        (2, "2026-11-21", "Loka", "Backend Engineer", "Discarded", ""),
    ])
    cambios = await sincronizar(db, test_user.id, leer_career_ops(str(ruta)))
    await db.commit()
    apps = await _de_career_ops(db, test_user)
    assert [c.career_ops_id for c in cambios] == [1]
    assert apps[1].status == "Applied" and 2 not in apps

    # Responded no cambia el estado de JobAnalyzer pero si cuenta como cambio.
    _tracker(ruta, [(1, "2026-11-20", "HPE", "Software Engineer Junior", "Responded", "")])
    cambios = await sincronizar(db, test_user.id, leer_career_ops(str(ruta)))
    assert [(c.antes, c.estado_career_ops) for c in cambios] == [("Applied", "Responded")]

    _tracker(ruta, [(1, "2026-11-20", "HPE", "Software Engineer Junior", "Interview", "")])
    cambios = await sincronizar(db, test_user.id, leer_career_ops(str(ruta)))
    await db.commit()
    assert cambios[0].ahora == "Interview"
    assert (await _de_career_ops(db, test_user))[1].status == "Interview"

    # Sin cambios en career-ops, no hay nada que avisar.
    assert await sincronizar(db, test_user.id, leer_career_ops(str(ruta))) == []

    # El fixture borra el usuario al terminar: sus postulaciones van antes.
    for app in (await _de_career_ops(db, test_user)).values():
        await db.delete(app)
    await db.commit()


async def test_sin_base_de_career_ops_no_falla(tmp_path):
    assert leer_career_ops(str(tmp_path / "no-existe.db")) == []


def test_aviso_solo_por_interes_y_nunca_por_rechazo():
    from app.services.aviso import armar, avisables
    from app.services.career_ops import Cambio
    from app.sync_career_ops import _asunto_del_correo

    cambios = [
        Cambio(1, "HPE", "Software Engineer", "Interview", "Applied", "Interview"),
        Cambio(2, "Loka", "Backend", "Rejected", "Applied", "Rejected"),
        Cambio(3, "Encora", "Dev", "Responded", "Applied", "Applied"),
        Cambio(4, "Intel", "Dev", "Interview", None, "Interview"),  # recién importada
    ]
    assert [c.career_ops_id for c in avisables(cambios)] == [1, 3]

    nota = "vino de LinkedIn; [gmail:a1] Re: tu postulación; [gmail:b2] Entrevista HPE"
    assert _asunto_del_correo(nota) == "Entrevista HPE"
    msg = armar(cambios[0], _asunto_del_correo(nota))
    assert msg["Subject"] == "HPE quiere entrevistarte (Software Engineer)"
    assert "Entrevista HPE" in msg.get_content()
