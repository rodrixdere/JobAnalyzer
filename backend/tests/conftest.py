import groq
import httpx
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import pool
from app.main import app
from app.db.session import get_db
from app.db.base import Base
from app.models.user import User
from app.models.profile import UserProfile
from app.models.analysis import Analysis
from app.models.tracker import JobApplication
from app.core.security import hash_password, create_access_token
from app.core.config import settings
import uuid

# Los fixtures crean y borran filas, así que esto tiene que apuntar a la base de
# tests. Antes se armaba una URL "postgres_test" que después no se usaba: el
# engine iba contra DATABASE_URL, o sea contra la base real.
TEST_DB_URL = settings.TEST_DATABASE_URL or settings.DATABASE_URL

engine_test = create_async_engine(
    TEST_DB_URL,
    poolclass=pool.NullPool,
)

TestSessionLocal = sessionmaker(
    bind=engine_test,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def override_get_db():
    async with TestSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


app.dependency_overrides[get_db] = override_get_db


@pytest_asyncio.fixture(scope="session", autouse=True)
async def limpiar_base_de_tests():
    """Deja la base de tests vacía antes de la corrida.

    Varios tests dan por sentado que arrancan de cero (registrar un email fijo,
    contar filas). Sin esto, la segunda corrida falla con 400 "ya registrado"
    por lo que dejó la primera, y encima algunos teardown fallan a mitad de
    camino y no limpian lo suyo.

    SQLite no tiene TRUNCATE, así que se rehace el esquema entero. De paso, la
    base de tests no necesita que le corran alembic para existir.
    """
    async with engine_test.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield


@pytest_asyncio.fixture(scope="function")
async def client():
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test"
    ) as ac:
        yield ac


@pytest_asyncio.fixture(scope="function")
async def db():
    async with TestSessionLocal() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture(scope="function")
async def test_user(db: AsyncSession):
    user = User(
        id=uuid.uuid4(),
        email=f"test_{uuid.uuid4().hex[:8]}@test.com",
        password=hash_password("TestPass123!"),
        is_active=True,
        is_admin=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    yield user
    await db.delete(user)
    await db.commit()


@pytest_asyncio.fixture(scope="function")
async def test_admin(db: AsyncSession):
    admin = User(
        id=uuid.uuid4(),
        email=f"admin_{uuid.uuid4().hex[:8]}@test.com",
        password=hash_password("AdminPass123!"),
        is_active=True,
        is_admin=True,
    )
    db.add(admin)
    await db.commit()
    await db.refresh(admin)
    yield admin
    await db.delete(admin)
    await db.commit()


@pytest_asyncio.fixture(scope="function")
async def user_token(test_user: User):
    return create_access_token(str(test_user.id))


@pytest_asyncio.fixture(scope="function")
async def admin_token(test_admin: User):
    return create_access_token(str(test_admin.id))


@pytest_asyncio.fixture(scope="function")
async def auth_headers(user_token: str):
    return {"Authorization": f"Bearer {user_token}"}


@pytest_asyncio.fixture(scope="function")
async def admin_headers(admin_token: str):
    return {"Authorization": f"Bearer {admin_token}"}

@pytest.fixture(autouse=True)
def groq_simulado(request, monkeypatch):
    """Los tests no llaman a Groq: cualquier usuario recibe un cliente de mentira.

    Los que prueban la key real se marcan con @pytest.mark.groq_real.
    """
    if request.node.get_closest_marker("groq_real"):
        return

    class SinConexion:
        """Como si Groq no contestara; los tests que necesitan una respuesta la simulan aparte."""
        def __init__(self):
            self.chat = self.completions = self

        async def create(self, **_):
            raise groq.APIConnectionError(request=httpx.Request("POST", "https://api.groq.com"))

    for modulo in ("app.api.analysis", "app.api.cvs", "app.api.profile"):
        monkeypatch.setattr(f"{modulo}.cliente_para", lambda user: SinConexion())
