from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from app.db.session import get_db
from app.models.analysis import Analysis
from app.models.cv import Cv
from app.models.profile import UserProfile
from app.models.user import User
from app.schemas.analysis import AnalysisCreate, AnalysisResponse, AnalysisListItem, ReanalyzeRequest
from app.services.llm import analyze_job_offer, NoRequirementsFound
from app.services.groq_client import cliente_para
from app.services.job_fetch import fetch_job_text, JobFetchError
from app.core.dependencies import get_current_user
import uuid

router = APIRouter()


async def _fuente(db: AsyncSession, user: User, cv_id: uuid.UUID | None) -> tuple[dict, uuid.UUID | None, str | None]:
    """Contra qué se compara la oferta: un CV guardado, o el perfil si no se pidió ninguno.

    Devuelve también con qué queda etiquetado el análisis, que es lo que después
    deja ver en el historial qué versión del CV puntea mejor.
    """
    if cv_id:
        result = await db.execute(select(Cv).where(Cv.id == cv_id, Cv.user_id == user.id))
        fuente = result.scalar_one_or_none()
        if not fuente:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV no encontrado")
        etiqueta = fuente.name
    else:
        result = await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))
        fuente = result.scalar_one_or_none()
        if not fuente:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Debes crear tu perfil antes de analizar una oferta")
        etiqueta = None

    # El perfil va entero. Antes solo salian skills y experiencia, y el modelo
    # marcaba como faltantes el titulo, el ingles y el uso de LLMs, que estan
    # en educacion, idiomas y proyectos. Hundia el score de toda oferta.
    datos = {
        "skills": fuente.skills,
        "experience": fuente.experience,
        "education": fuente.education,
        "languages": fuente.languages,
        "projects": fuente.projects,
    }
    return datos, cv_id, etiqueta


async def _analizar(user: User, datos: dict, job_text: str, job_url: str | None) -> dict:
    try:
        return await analyze_job_offer(datos, job_text, cliente_para(user))
    except NoRequirementsFound:
        # El modelo respondió bien pero no encontró requisitos. Con texto pegado
        # eso significa que la oferta es muy vaga; viniendo de un link casi
        # siempre significa que lo que se bajó no era la oferta.
        if job_url:
            snippet = " ".join(job_text.split())[:180]
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "Se leyó la página pero no contiene requisitos reconocibles, "
                    "así que probablemente no sea la oferta. Copiá y pegá el texto.\n\n"
                    f"Lo que se leyó empieza así: \"{snippet}...\""
                ),
            )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No se encontraron requisitos en ese texto. ¿Pegaste la oferta completa?",
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))


@router.post("/", response_model=AnalysisResponse)
async def create_analysis(
    payload: AnalysisCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    datos, cv_id, cv_name = await _fuente(db, user, payload.cv_id)

    job_text = payload.job_text
    if not job_text:
        try:
            job_text = await fetch_job_text(payload.job_url)
        except JobFetchError as e:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    llm_result = await _analizar(user, datos, job_text, payload.job_url)

    analysis = Analysis(
        user_id=user.id,
        job_title=llm_result.get("job_title"),
        company=llm_result.get("company"),
        job_text=job_text,
        required_skills=llm_result["required_skills"],
        matching_skills=llm_result["matching_skills"],
        missing_skills=llm_result["missing_skills"],
        match_score=llm_result["match_score"],
        summary=llm_result["summary"],
        breakdown=llm_result["breakdown"],
        strengths=llm_result["strengths"],
        blockers=llm_result["blockers"],
        source_url=payload.job_url,
        cv_id=cv_id,
        cv_name=cv_name,
    )
    db.add(analysis)
    await db.flush()
    return analysis


@router.post("/{analysis_id}/reanalyze", response_model=AnalysisResponse)
async def reanalyze(
    analysis_id: uuid.UUID,
    payload: ReanalyzeRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """La misma oferta contra otro CV, para ver con cuál conviene postularse.

    No se vuelve a bajar la página ni se le pregunta al modelo el puesto y la
    empresa: se reusa el texto guardado y esos dos datos salen del análisis
    original. Así lo único que cambia entre corridas es el CV, y las dos quedan
    en el mismo grupo del historial en vez de verse como dos ofertas distintas.
    """
    result = await db.execute(
        select(Analysis).where(Analysis.id == analysis_id, Analysis.user_id == user.id)
    )
    original = result.scalar_one_or_none()
    if not original:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Análisis no encontrado")

    datos, cv_id, cv_name = await _fuente(db, user, payload.cv_id)
    llm_result = await _analizar(user, datos, original.job_text, original.source_url)

    analysis = Analysis(
        user_id=user.id,
        job_title=original.job_title,
        company=original.company,
        job_text=original.job_text,
        required_skills=llm_result["required_skills"],
        matching_skills=llm_result["matching_skills"],
        missing_skills=llm_result["missing_skills"],
        match_score=llm_result["match_score"],
        summary=llm_result["summary"],
        breakdown=llm_result["breakdown"],
        strengths=llm_result["strengths"],
        blockers=llm_result["blockers"],
        source_url=original.source_url,
        cv_id=cv_id,
        cv_name=cv_name,
        root_id=original.root_id or original.id,
    )
    db.add(analysis)
    await db.flush()
    return analysis


@router.get("/", response_model=list[AnalysisListItem])
async def get_analyses(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Analysis)
        .where(Analysis.user_id == user.id)
        .order_by(Analysis.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{analysis_id}", response_model=AnalysisResponse)
async def get_analysis(
    analysis_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Analysis).where(Analysis.id == analysis_id, Analysis.user_id == user.id)
    )
    analysis = result.scalar_one_or_none()

    if not analysis:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Análisis no encontrado")

    return analysis


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_analysis(
    analysis_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Analysis).where(Analysis.id == analysis_id, Analysis.user_id == user.id)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Análisis no encontrado")

    await db.execute(delete(Analysis).where(Analysis.id == analysis_id))
