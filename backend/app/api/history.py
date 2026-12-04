import hashlib
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.analysis import Analysis
from app.models.tracker import JobApplication
from app.models.user import User
from app.schemas.history import HistoryEntry, HistoryAnalysis, HistoryApplication

router = APIRouter()


def normalizar(v) -> str:
    return (v or "").strip().lower()


def raiz(a) -> uuid.UUID:
    """El analisis del que cuelga este. Uno suelto es su propia raiz."""
    return a.root_id or a.id


def firma(a) -> str:
    """Hash del texto de la oferta, ignorando espacios y mayusculas.

    Se guarda en el objeto porque agrupar compara todos contra todos y el texto
    de una oferta son varios miles de caracteres.
    """
    if not hasattr(a, "_firma"):
        limpio = " ".join((a.job_text or "").split()).lower()
        a._firma = hashlib.md5(limpio.encode()).hexdigest() if limpio else ""
    return a._firma


def misma_oferta(a, b) -> bool:
    """Si dos analisis hablan del mismo aviso.

    Un re-analisis lleva la raiz apuntando al original, asi que ahi no hace
    falta adivinar nada. Lo de abajo es para los analisis viejos y para cuando
    la misma oferta se cargo dos veces por separado.

    Sin raiz ni texto igual quedan el link y los nombres, y ahi hacen falta dos
    senales porque ninguna alcanza sola: el mismo aviso puede analizarse desde
    el link una vez y pegando el texto otra, y ahi no hay URL que comparar; y el
    modelo escribe el nombre de la empresa distinto entre corridas ("Power
    Digital" y "Power Digital Marketing" son la misma). Por eso, sin URL, se
    exige mismo puesto y que un nombre de empresa contenga al otro. Sin puesto
    no se agrupa: es preferible partir de mas que mezclar dos ofertas distintas.
    """
    if raiz(a) == raiz(b):
        return True

    # Mismo texto pegado es el mismo aviso, aunque el modelo no le haya sacado
    # la empresa. Es lo que junta las corridas de antes del re-analisis.
    if firma(a) and firma(a) == firma(b):
        return True

    if a.source_url and b.source_url:
        return a.source_url == b.source_url

    ta, tb = normalizar(a.job_title), normalizar(b.job_title)
    if not ta or ta != tb:
        return False

    ca, cb = normalizar(a.company), normalizar(b.company)
    if not ca or not cb:
        return False
    return ca in cb or cb in ca


def coincide_postulacion(app, items) -> bool:
    """Si una postulacion corresponde al grupo, por link o por nombre."""
    if app.analysis_id and any(i.id == app.analysis_id for i in items):
        return True
    if app.link and any(i.source_url == app.link for i in items):
        return True
    tp, cp = normalizar(app.job_title), normalizar(app.company)
    for i in items:
        ti, ci = normalizar(i.job_title), normalizar(i.company)
        if tp and tp == ti and cp and ci and (cp in ci or ci in cp):
            return True
    return False


async def _armar(db: AsyncSession, user: User) -> list[HistoryEntry]:
    result = await db.execute(
        select(Analysis)
        .where(Analysis.user_id == user.id)
        .order_by(Analysis.created_at.desc())
    )
    analyses = result.scalars().all()

    result = await db.execute(
        select(JobApplication).where(JobApplication.user_id == user.id)
    )
    apps = result.scalars().all()

    # Agrupado por transitividad: un analisis entra al primer grupo con el que
    # comparta senal. Asi "link" y "texto pegado" del mismo aviso caen juntos.
    grupos: list[list[Analysis]] = []
    for a in analyses:
        for g in grupos:
            if any(misma_oferta(a, x) for x in g):
                g.append(a)
                break
        else:
            grupos.append([a])

    salida = []
    for items in grupos:
        ultimo, primero = items[0], items[-1]   # ya vienen del mas nuevo al mas viejo
        app = next((x for x in apps if coincide_postulacion(x, items)), None)

        # El nombre mas completo del grupo: el modelo a veces recorta la empresa.
        empresa = max((i.company or "" for i in items), key=len) or None
        puesto = max((i.job_title or "" for i in items), key=len) or None
        link = next((i.source_url for i in items if i.source_url), None)

        # La oferta vale lo que su mejor corrida: el punto de reanalizar con
        # otro CV es saber con cual conviene postularse, y probar uno peor no
        # tiene por que hundir la oferta en la lista. Ante empate gana el mas
        # viejo, que es el CV que ya venia sirviendo.
        mejor = max(reversed(items), key=lambda i: i.match_score)

        salida.append(HistoryEntry(
            key=str(ultimo.id),
            job_title=puesto,
            company=empresa,
            source_url=link,
            summary=mejor.summary,
            latest_score=ultimo.match_score,
            first_score=primero.match_score,
            best_score=mejor.match_score,
            best_id=mejor.id,
            best_cv_name=mejor.cv_name,
            # Cuanto gano la oferta desde el primer analisis. Con uno solo es 0.
            delta=mejor.match_score - primero.match_score,
            analyses=[
                HistoryAnalysis(
                    id=i.id,
                    match_score=i.match_score,
                    cv_name=i.cv_name,
                    created_at=i.created_at,
                )
                for i in items
            ],
            application=HistoryApplication(
                id=app.id, status=app.status, date_applied=app.date_applied
            ) if app else None,
        ))

    return salida


@router.get("/", response_model=list[HistoryEntry])
async def list_history(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Todo lo analizado, agrupado por oferta y cruzado con el tracker.

    El tracker solo sabe de lo que ya paso a postulacion. Aca entra tambien lo
    analizado y descartado, y se ve como se movio el score de una misma oferta
    entre analisis, que es lo que dice si ya conviene postularse.
    """
    return await _armar(db, user)


@router.get("/{analysis_id}", response_model=HistoryEntry)
async def get_history_entry(
    analysis_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """El grupo al que pertenece un analisis, para la pagina de la oferta.

    Se busca por cualquiera de sus analisis y no solo por el mas nuevo: al
    volver a analizar la oferta, el id de la URL queda viejo pero sigue siendo
    valido para llegar al mismo grupo.
    """
    for e in await _armar(db, user):
        if any(a.id == analysis_id for a in e.analyses):
            return e
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Oferta no encontrada")
