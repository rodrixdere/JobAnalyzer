import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from sqlalchemy import delete

from app.models.analysis import Analysis
from app.models.cv import Cv
from app.models.profile import UserProfile
from app.models.user import User

CV_PARSEADO = {
    "full_name": "Test User",
    "professional_title": "QA Engineer",
    "skills": ["Playwright", "Python"],
    "experience": [{"title": "QA", "company": "Corp", "years": 1.0}],
    "projects": [],
    "education": [],
    "languages": ["Spanish"],
    "links": {},
}


def analisis_con(score: int) -> dict:
    return {
        "job_title": "Frontend Developer",
        "company": "TechCorp",
        "required_skills": ["React"],
        "matching_skills": ["React"],
        "missing_skills": [],
        "match_score": score,
        "summary": f"Match de {score}",
        "breakdown": [
            {"requirement": "React", "kind": "must", "weight": 5, "status": "met", "evidence": "x"}
        ],
        "strengths": [],
        "blockers": [],
    }


@pytest.fixture
async def test_profile(db: AsyncSession, test_user: User):
    profile = UserProfile(
        id=uuid.uuid4(),
        user_id=test_user.id,
        raw_text="Fullstack developer with React and Python experience",
        full_name="Test User",
        professional_title="Software Engineer",
        email="test@test.com",
        skills=["React", "Python"],
        experience=[{"title": "Dev", "company": "Corp", "years": 2.0}],
        projects=[],
        education=[],
        languages=["Spanish"],
        links={"github": None, "linkedin": None, "portfolio": None},
    )
    db.add(profile)
    await db.commit()
    await db.refresh(profile)
    yield profile
    await db.delete(profile)
    await db.commit()


@pytest.fixture(autouse=True)
async def limpiar(db: AsyncSession, test_user: User):
    """Los CVs y análisis se crean por el API, así que hay que borrarlos acá.

    Sin esto el fixture del usuario no lo puede borrar: quedan filas apuntando
    a él y el teardown revienta con la foreign key.
    """
    yield
    await db.execute(delete(Analysis).where(Analysis.user_id == test_user.id))
    await db.execute(delete(Cv).where(Cv.user_id == test_user.id))
    await db.commit()


@pytest.fixture
def parse_cv_falso(monkeypatch):
    async def fake(_texto: str, _cliente) -> dict:
        return dict(CV_PARSEADO)

    monkeypatch.setattr("app.api.cvs.parse_cv", fake)


class TestBibliotecaDeCvs:
    async def test_sin_auth(self, client: AsyncClient):
        res = await client.get("/api/cvs/")
        assert res.status_code in [401, 403]

    async def test_crear_y_listar(self, client: AsyncClient, auth_headers, parse_cv_falso):
        res = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "Perfil QA", "text": "CV de prueba"}
        )
        assert res.status_code == 201
        assert res.json()["name"] == "Perfil QA"
        assert res.json()["skills"] == ["Playwright", "Python"]

        res = await client.get("/api/cvs/", headers=auth_headers)
        assert [c["name"] for c in res.json()] == ["Perfil QA"]

    async def test_nombre_repetido(self, client: AsyncClient, auth_headers, parse_cv_falso):
        await client.post("/api/cvs/", headers=auth_headers, json={"name": "Konrad", "text": "CV"})
        res = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "konrad", "text": "CV"}
        )
        assert res.status_code == 409

    async def test_renombrar(self, client: AsyncClient, auth_headers, parse_cv_falso):
        creado = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "Sin nombre", "text": "CV"}
        )
        cv_id = creado.json()["id"]
        res = await client.patch(
            f"/api/cvs/{cv_id}", headers=auth_headers, json={"name": "Equifax - SWE"}
        )
        assert res.status_code == 200
        assert res.json()["name"] == "Equifax - SWE"

    async def test_cv_de_otro_no_se_ve(self, client: AsyncClient, auth_headers, parse_cv_falso, db, test_admin):
        from app.core.security import create_access_token

        creado = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "Privado", "text": "CV"}
        )
        otro = {"Authorization": f"Bearer {create_access_token(str(test_admin.id))}"}
        res = await client.get(f"/api/cvs/{creado.json()['id']}", headers=otro)
        assert res.status_code == 404


class TestReanalisis:
    async def test_la_misma_oferta_no_se_duplica(
        self, client: AsyncClient, auth_headers, test_profile, parse_cv_falso, monkeypatch
    ):
        """Reanalizar con otro CV suma una corrida a la oferta, no una oferta nueva."""
        scores = iter([60, 82])

        async def fake_analyze(_perfil, _texto, _cliente):
            return analisis_con(next(scores))

        monkeypatch.setattr("app.api.analysis.analyze_job_offer", fake_analyze)

        cv = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "Equifax - SWE", "text": "CV"}
        )
        primero = await client.post(
            "/api/analysis/", headers=auth_headers, json={"job_text": "We need a React developer"}
        )
        assert primero.status_code == 200
        assert primero.json()["cv_name"] is None

        segundo = await client.post(
            f"/api/analysis/{primero.json()['id']}/reanalyze",
            headers=auth_headers,
            json={"cv_id": cv.json()["id"]},
        )
        assert segundo.status_code == 200
        assert segundo.json()["cv_name"] == "Equifax - SWE"
        assert segundo.json()["match_score"] == 82

        historial = await client.get("/api/history/", headers=auth_headers)
        assert len(historial.json()) == 1

        entrada = historial.json()[0]
        assert len(entrada["analyses"]) == 2
        assert entrada["best_score"] == 82
        assert entrada["best_cv_name"] == "Equifax - SWE"
        assert entrada["first_score"] == 60
        assert entrada["delta"] == 22

        # Se llega al grupo por cualquiera de las dos corridas.
        for a in entrada["analyses"]:
            assert (await client.get(f"/api/history/{a['id']}", headers=auth_headers)).status_code == 200

    async def test_un_score_peor_no_baja_la_oferta(
        self, client: AsyncClient, auth_headers, test_profile, parse_cv_falso, monkeypatch
    ):
        scores = iter([75, 40])

        async def fake_analyze(_perfil, _texto, _cliente):
            return analisis_con(next(scores))

        monkeypatch.setattr("app.api.analysis.analyze_job_offer", fake_analyze)

        cv = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "CV generico", "text": "CV"}
        )
        primero = await client.post(
            "/api/analysis/", headers=auth_headers, json={"job_text": "We need a React developer"}
        )
        await client.post(
            f"/api/analysis/{primero.json()['id']}/reanalyze",
            headers=auth_headers,
            json={"cv_id": cv.json()["id"]},
        )

        entrada = (await client.get("/api/history/", headers=auth_headers)).json()[0]
        assert entrada["best_score"] == 75
        assert entrada["best_cv_name"] is None
        assert entrada["latest_score"] == 40

    async def test_borrar_el_cv_deja_el_nombre_en_el_analisis(
        self, client: AsyncClient, auth_headers, test_profile, parse_cv_falso, monkeypatch
    ):
        async def fake_analyze(_perfil, _texto, _cliente):
            return analisis_con(70)

        monkeypatch.setattr("app.api.analysis.analyze_job_offer", fake_analyze)

        cv = await client.post(
            "/api/cvs/", headers=auth_headers, json={"name": "Temporal", "text": "CV"}
        )
        analisis = await client.post(
            "/api/analysis/",
            headers=auth_headers,
            json={"job_text": "We need a React developer", "cv_id": cv.json()["id"]},
        )
        assert analisis.json()["cv_name"] == "Temporal"

        assert (await client.delete(f"/api/cvs/{cv.json()['id']}", headers=auth_headers)).status_code == 204

        # La FK deja el id en NULL; lo que sobrevive es el nombre, que es lo que
        # el historial muestra para saber con qué se corrió cada análisis.
        res = await client.get(f"/api/analysis/{analisis.json()['id']}", headers=auth_headers)
        assert res.json()["cv_name"] == "Temporal"

    async def test_cv_inexistente(
        self, client: AsyncClient, auth_headers, test_profile, monkeypatch
    ):
        async def fake_analyze(_perfil, _texto, _cliente):
            return analisis_con(70)

        monkeypatch.setattr("app.api.analysis.analyze_job_offer", fake_analyze)

        res = await client.post(
            "/api/analysis/",
            headers=auth_headers,
            json={"job_text": "We need a React developer", "cv_id": str(uuid.uuid4())},
        )
        assert res.status_code == 404
