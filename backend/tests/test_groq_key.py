import uuid

import groq
import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cifrado import cifrar
from app.models.profile import UserProfile
from app.models.user import User
from app.services import groq_client
from app.services.groq_client import SinClaveGroq, cliente_para

KEY = "gsk_prueba_1234567890abcd"


def _error_de_auth():
    respuesta = httpx.Response(401, request=httpx.Request("GET", "https://api.groq.com"))
    return groq.AuthenticationError("Invalid API Key", response=respuesta, body=None)


class _GroqFalso:
    """Reemplaza a AsyncGroq en el endpoint: acepta o rechaza la key sin salir a internet."""
    valida = True

    def __init__(self, api_key):
        self.models = self

    async def list(self):
        if not _GroqFalso.valida:
            raise _error_de_auth()


@pytest.fixture
def groq_falso(monkeypatch):
    _GroqFalso.valida = True
    monkeypatch.setattr("app.api.profile.AsyncGroq", _GroqFalso)
    return _GroqFalso


class TestClientePara:
    def test_usuario_sin_key_no_puede_analizar(self):
        with pytest.raises(SinClaveGroq):
            cliente_para(User(is_admin=False, groq_api_key=None))

    def test_usa_la_key_del_usuario(self):
        cliente = cliente_para(User(is_admin=False, groq_api_key=cifrar(KEY)))
        assert cliente.api_key == KEY

    def test_admin_sin_key_usa_la_del_servidor(self, monkeypatch):
        monkeypatch.setattr(groq_client.settings, "GROQ_API_KEY", "gsk_servidor")
        assert cliente_para(User(is_admin=True, groq_api_key=None)).api_key == "gsk_servidor"

    def test_un_usuario_comun_nunca_usa_la_del_servidor(self, monkeypatch):
        monkeypatch.setattr(groq_client.settings, "GROQ_API_KEY", "gsk_servidor")
        with pytest.raises(SinClaveGroq):
            cliente_para(User(is_admin=False, groq_api_key=None))

    def test_key_ilegible_pide_cargarla_de_nuevo(self):
        with pytest.raises(SinClaveGroq, match="Volvé a cargarla"):
            cliente_para(User(is_admin=False, groq_api_key="no-es-un-token-fernet"))


class TestEndpoints:
    async def test_guardar_ver_y_borrar(self, client: AsyncClient, auth_headers, groq_falso):
        res = await client.get("/api/profile/groq-key", headers=auth_headers)
        assert res.json() == {"configurada": False, "final": None}

        res = await client.put("/api/profile/groq-key", headers=auth_headers, json={"api_key": f"  {KEY}  "})
        assert res.status_code == 200
        assert res.json() == {"configurada": True, "final": "abcd"}

        res = await client.get("/api/profile/groq-key", headers=auth_headers)
        assert res.json()["configurada"] is True

        res = await client.delete("/api/profile/groq-key", headers=auth_headers)
        assert res.json() == {"configurada": False, "final": None}

    async def test_se_guarda_cifrada(self, client: AsyncClient, auth_headers, groq_falso, db: AsyncSession, test_user: User):
        await client.put("/api/profile/groq-key", headers=auth_headers, json={"api_key": KEY})
        await db.refresh(test_user)
        assert test_user.groq_api_key and KEY not in test_user.groq_api_key

    async def test_key_rechazada_por_groq_no_se_guarda(self, client: AsyncClient, auth_headers, groq_falso):
        groq_falso.valida = False
        res = await client.put("/api/profile/groq-key", headers=auth_headers, json={"api_key": KEY})
        assert res.status_code == 400
        res = await client.get("/api/profile/groq-key", headers=auth_headers)
        assert res.json()["configurada"] is False

    async def test_key_vacia(self, client: AsyncClient, auth_headers, groq_falso):
        res = await client.put("/api/profile/groq-key", headers=auth_headers, json={"api_key": "   "})
        assert res.status_code == 400

    async def test_sin_sesion(self, client: AsyncClient):
        res = await client.get("/api/profile/groq-key")
        assert res.status_code in (401, 403)


@pytest.mark.groq_real
async def test_analizar_sin_key_dice_donde_cargarla(client: AsyncClient, auth_headers, db: AsyncSession, test_user: User):
    perfil = UserProfile(
        id=uuid.uuid4(), user_id=test_user.id, raw_text="dev", skills=["React"],
        experience=[], projects=[], education=[], languages=[], links={},
    )
    db.add(perfil)
    await db.commit()

    res = await client.post("/api/analysis/", headers=auth_headers, json={"job_text": "We need a React developer"})
    assert res.status_code == 400
    assert "Mi perfil" in res.json()["detail"]

    await db.delete(perfil)
    await db.commit()
