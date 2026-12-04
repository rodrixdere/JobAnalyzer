import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.cv import Cv
from app.models.user import User
from app.schemas.cv import CvCreate, CvListItem, CvRename, CvResponse
from app.services.cv_parser import parse_cv
from app.services.groq_client import cliente_para
from app.services.file_parser import extract_text_from_file

router = APIRouter()


async def _nombre_libre(db: AsyncSession, user: User, name: str, excluir: uuid.UUID | None = None):
    """Dos CVs con el mismo nombre vuelven inútil el selector y el historial."""
    q = select(Cv).where(Cv.user_id == user.id, func.lower(Cv.name) == name.lower())
    if excluir:
        q = q.where(Cv.id != excluir)
    if (await db.execute(q)).scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f'Ya tenés un CV que se llama "{name}"',
        )


async def _guardar(db: AsyncSession, user: User, name: str, cv_text: str) -> Cv:
    extracted = await parse_cv(cv_text, cliente_para(user))

    cv = Cv(
        user_id=user.id,
        name=name,
        raw_text=cv_text,
        full_name=extracted.get("full_name"),
        professional_title=extracted.get("professional_title"),
        skills=extracted.get("skills", []),
        experience=extracted.get("experience", []),
        projects=extracted.get("projects", []),
        education=extracted.get("education", []),
        languages=extracted.get("languages", []),
    )
    db.add(cv)
    await db.flush()
    return cv


@router.get("/", response_model=list[CvListItem])
async def list_cvs(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Cv).where(Cv.user_id == user.id).order_by(Cv.created_at.desc())
    )
    return result.scalars().all()


@router.post("/", response_model=CvResponse, status_code=status.HTTP_201_CREATED)
async def create_cv(
    payload: CvCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await _nombre_libre(db, user, payload.name)
    return await _guardar(db, user, payload.name, payload.text)


@router.post("/upload", response_model=CvResponse, status_code=status.HTTP_201_CREATED)
async def upload_cv(
    file: UploadFile = File(...),
    name: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No se recibió ningún archivo")

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El archivo está vacío")

    try:
        cv_text = extract_text_from_file(file.filename, file_bytes)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    if not cv_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No se pudo extraer texto del archivo")

    # Sin nombre, el del archivo: es el que el usuario ya eligió al guardarlo.
    nombre = (name or "").strip() or file.filename.rsplit(".", 1)[0]
    await _nombre_libre(db, user, nombre)
    return await _guardar(db, user, nombre, cv_text)


@router.get("/{cv_id}", response_model=CvResponse)
async def get_cv(
    cv_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Cv).where(Cv.id == cv_id, Cv.user_id == user.id))
    cv = result.scalar_one_or_none()
    if not cv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV no encontrado")
    return cv


@router.patch("/{cv_id}", response_model=CvResponse)
async def rename_cv(
    cv_id: uuid.UUID,
    payload: CvRename,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Cv).where(Cv.id == cv_id, Cv.user_id == user.id))
    cv = result.scalar_one_or_none()
    if not cv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV no encontrado")

    await _nombre_libre(db, user, payload.name, excluir=cv.id)
    cv.name = payload.name
    await db.flush()
    return cv


@router.delete("/{cv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cv(
    cv_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Borra el CV. Los análisis que lo usaron se quedan con el nombre guardado."""
    result = await db.execute(select(Cv).where(Cv.id == cv_id, Cv.user_id == user.id))
    cv = result.scalar_one_or_none()
    if not cv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV no encontrado")

    await db.delete(cv)
