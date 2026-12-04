# Job Offer Analyzer

Aplicación full-stack para analizar la compatibilidad entre tu perfil profesional y ofertas de trabajo usando un LLM. Subís tu CV, la app extrae tus skills y experiencia, y compara cada oferta contra tu perfil devolviendo un *match score*, las skills que cumplís y las que te faltan. Incluye un tracker tipo Kanban para gestionar tus postulaciones y un panel de administración de usuarios.

## Características

- **Parseo de CV con IA** — Subí un PDF/DOCX (o pegá el texto) y el LLM extrae nombre, título, skills, experiencia, proyectos, educación, idiomas y enlaces.
- **Análisis de compatibilidad** — Pegá el texto de una oferta **o su link** y obtené `match_score` (0–100), skills requeridas, skills que coinciden, skills faltantes y un resumen.
- **Desglose del puntaje** — El score no lo inventa el LLM: sale de un promedio ponderado de los requisitos, y la app muestra requisito por requisito cuánto pesa, si lo cumplís y cuántos puntos aporta.
- **Solo puntúa lo que sabés hacer** — Cada requisito se clasifica en `skill`, `seniority` (años pedidos) o `logistics` (presencial, híbrido, mudarse, viajar, zona horaria, turnos, disponibilidad). La logística nunca entra al puntaje: se acepta o no, pero no es una habilidad. Los años entran solo si la oferta pide 4 o más *y* además te falta algo de las habilidades. Las filas excluidas se siguen viendo marcadas como "no cuenta", así que el número sigue siendo explicable.
- **PWA** — Instalable en el celular y accesible desde cualquier dispositivo del tailnet.
- **Tracker de postulaciones** — Seguimiento de aplicaciones con estado, fechas (aplicación, entrevista, deadline), keywords, link y notas.
- **Autenticación** — Registro/login con JWT; cuentas que pueden pausarse.
- **Panel de admin** — Listar, crear, pausar/activar y eliminar usuarios.

## Stack

**Backend**
- FastAPI + Uvicorn
- SQLAlchemy (async) + Alembic
- SQLite (aiosqlite) — un archivo en `backend/data/`
- Groq SDK — modelo configurable con `GROQ_MODEL`
- JWT (python-jose) + bcrypt (passlib)
- PyMuPDF y python-docx para extraer texto de PDF/DOCX
- Pytest

**Frontend**
- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- React Router v7
- lucide-react

## Estructura

```
jobanalyzer/
├── backend/
│   ├── app/
│   │   ├── api/          # Routers: auth, profile, analysis, tracker, admin
│   │   ├── core/         # Config, seguridad (JWT), dependencias, cliente Groq
│   │   ├── db/           # Engine async, sesión, base declarativa
│   │   ├── models/       # User, UserProfile, Analysis, JobApplication
│   │   ├── schemas/      # Modelos Pydantic de request/response
│   │   ├── services/     # Parseo de CV, análisis de oferta, extracción de archivos
│   │   └── main.py       # App FastAPI + CORS + routers
│   ├── alembic/          # Migraciones
│   ├── tests/            # Tests con Pytest
│   └── requirements.txt
└── frontend/
    └── src/
        ├── pages/        # Dashboard, MyProfile, JobCompatibility, JobTracker, Login, AdminPanel
        ├── components/   # Sidebar
        ├── services/     # Cliente API (fetch)
        ├── hooks/        # useAuth
        └── types/        # Tipos compartidos
```

## Requisitos

- Python 3.11+
- Node.js 18+
- Una API key de [Groq](https://console.groq.com/keys) por cada usuario (gratis; ver abajo)

## Puesta en marcha

### Base de datos

Es SQLite: un archivo en `backend/data/jobanalyzer.db` que el backend abre directo. No
hay servidor de base, ni contenedor, ni nada que haya que prender antes. La ruta la arma
`app/core/config.py` sola, así que no hace falta configurarla.

`backend/data/` está en el `.gitignore`: adentro van los hashes de contraseña y los
análisis, que no se versionan.

Hasta el 2026-08-27 esto era un Postgres en Docker. Se migró porque obligaba a tener
Docker Desktop prendido para poder usar la app. El `docker-compose.yml` sigue en el repo
sin uso, para el día que la app salga a un servidor de verdad: en ese caso alcanza con
definir `DATABASE_URL` en el `.env` (los modelos siguen siendo compatibles con Postgres).

### Backend

```bash
cd backend
python -m venv venv
source venv/Scripts/activate   # En PowerShell: venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Creá el archivo `backend/.env` a partir de `.env.example` y completá los valores.

Aplicá las migraciones y levantá el servidor:

```bash
alembic upgrade head

uvicorn app.main:app --reload
```

La base de tests (`data/jobanalyzer_test.db`) no necesita alembic: el fixture de pytest
rehace el esquema en cada corrida.

La API queda en `http://localhost:8000` y la documentación interactiva en `http://localhost:8000/docs`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

El frontend corre en `http://localhost:5173`. Vite redirige las llamadas a `/api` hacia `http://localhost:8000` (ver `vite.config.ts`), así que no hace falta configurar la URL del backend.

En dev el service worker **no** se registra (`import.meta.env.PROD`), así que Vite no queda cacheando builds viejos.

## Producción: PWA en el tailnet

En producción no hay dos procesos. FastAPI sirve el build del frontend y el API desde el mismo
origen, y Tailscale Serve lo publica dentro del tailnet con HTTPS (que es requisito para que el
service worker funcione).

```
https://<tu-maquina>.<tu-tailnet>.ts.net:8443/   ->  127.0.0.1:8000  (job analyzer)
```

Se usa el 8443 para dejar libre la raíz del hostname para otro servicio.

### Cómo se levanta

| Archivo | Para qué |
|---|---|
| `start.bat` | Arranque manual con consola visible, para ver logs. |
| `start-hidden.vbs` | Arranque sin ventana. Hay una copia como `jobanalyzer.vbs` en la carpeta de Inicio de Windows, así que el server levanta solo al iniciar sesión. |
| `rebuild.bat` | Recompila el frontend. **Correlo después de tocar `frontend/src`**: el server sirve `frontend/dist`, no el código fuente. |

El backend escucha solo en `127.0.0.1`. Lo que lo expone al tailnet es Tailscale Serve, así que
la app nunca queda abierta a la red local ni a internet. La regla de Serve se guarda en el estado
de tailscaled y sobrevive a los reinicios; para sacarla:

```
tailscale serve --https=8443 off
```

### Instalarla en el celular

Con el teléfono conectado al tailnet, abrir `https://<tu-maquina>.<tu-tailnet>.ts.net:8443` y:

- **Android/Chrome:** menú ⋮ → Instalar app.
- **iPhone/Safari:** Compartir → Agregar a pantalla de inicio.

Requiere que la PC esté encendida: el server corre acá.

## La API key de Groq de cada usuario

Leer un CV y analizar una oferta llama a Groq, y **cada usuario usa su propia key**. Así nadie
gasta el cupo de otro y el dueño del servidor no paga los análisis de todos.

**Para el usuario:**

1. Entrar a [console.groq.com/keys](https://console.groq.com/keys) con una cuenta gratis y
   tocar **Create API Key**. Copiarla (empieza con `gsk_`): Groq la muestra una sola vez.
2. En JobAnalyzer, ir a **Mi perfil → Tu API key de Groq**, pegarla y tocar **Guardar key**.
3. Listo: el CV y los análisis ya funcionan. Para cambiarla, se pega otra encima; para
   sacarla, **Borrar**.

Al guardarla, el backend la prueba contra Groq (si está mal copiada avisa en el momento,
no en el primer análisis) y la guarda **cifrada** en la base. Nunca vuelve entera al
navegador: el perfil solo muestra sus últimos 4 caracteres.

**Para quien levanta el servidor:**

- La key se cifra con una clave derivada de `SECRET_KEY` (`app/core/cifrado.py`). Si cambiás
  `SECRET_KEY`, las keys guardadas quedan ilegibles y cada usuario tiene que volver a cargarla.
- `GROQ_API_KEY` en el `.env` es opcional. Solo la usa un **admin** que no cargó su propia key;
  un usuario común sin key recibe un aviso que le dice dónde cargarla.
- El tier gratis de Groq tiene límites por minuto y por día. Si un usuario los pasa, el
  análisis devuelve el error de Groq y vuelve a andar cuando se libera el cupo.

## Cómo se calcula el match score

El LLM no devuelve el puntaje. Devuelve un **desglose**: entre 5 y 12 requisitos sacados de la
oferta, cada uno con `kind` (`must` / `nice`), `weight` (1 a 5), `status` (`met` / `partial` /
`missing`) y la evidencia del perfil que justifica ese veredicto.

El puntaje sale de ahí, en `score_from_breakdown()` (`app/services/llm.py`):

```
score = sum(weight * factor) / sum(weight) * 100
factor: met=1.0, partial=0.5, missing=0.0
```

Y si algún requisito **excluyente** quedó en `missing`, el puntaje se topa en 69: no importa
cuántos deseables sobren, no podés quedar en "buen match" si falta algo que la oferta pide sí o sí.

La ventaja de calcularlo así es que el número es auditable. La app muestra cada fila con los
puntos que aporta, y esas filas suman el total que ves en el anillo.

## Analizar desde un link

`POST /api/analysis/` acepta `{"job_url": "..."}` además de `{"job_text": "..."}`. El backend baja
la página, le saca `script`, `style`, `nav`, `header`, `footer` y `form`, y se queda con el bloque
de texto más largo, probando primero los selectores típicos de LinkedIn e Indeed.

Limitaciones conocidas, que la UI avisa:

- Si la oferta se renderiza con JavaScript, no hay texto que extraer.
- Varios portales devuelven 403 a clientes automatizados.

En los dos casos el error pide pegar el texto a mano.

Por seguridad, `_assert_public_url()` resuelve el dominio y rechaza loopback, IPs privadas,
link-local y reservadas, para que el server no sirva de puente hacia la red interna.

## API

Todas las rutas cuelgan de `/api`. Las que no son `/api/auth/*` ni `/api/health` requieren el header `Authorization: Bearer <token>`.

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/auth/register` | Registrar usuario y obtener token |
| `POST` | `/api/auth/login` | Login y obtener token |
| `GET` | `/api/auth/me` | Datos del usuario autenticado |
| `POST` | `/api/profile/upload-cv` | Subir CV (PDF/DOCX) y parsearlo |
| `POST` | `/api/profile/parse-cv` | Parsear CV a partir de texto plano |
| `GET` | `/api/profile/` | Obtener el perfil |
| `PUT` | `/api/profile/` | Actualizar el perfil |
| `GET` | `/api/profile/groq-key` | Si hay key de Groq cargada y sus últimos 4 caracteres |
| `PUT` | `/api/profile/groq-key` | Verificar y guardar la key: `{api_key}` |
| `DELETE` | `/api/profile/groq-key` | Borrar la key |
| `POST` | `/api/analysis/` | Analizar una oferta: `{job_text}` o `{job_url}` |
| `GET` | `/api/analysis/` | Listar análisis |
| `GET` | `/api/analysis/{id}` | Ver un análisis |
| `DELETE` | `/api/analysis/{id}` | Eliminar un análisis |
| `GET` | `/api/tracker/` | Listar postulaciones |
| `POST` | `/api/tracker/` | Crear postulación |
| `PUT` | `/api/tracker/{id}` | Actualizar postulación |
| `DELETE` | `/api/tracker/{id}` | Eliminar postulación |
| `GET` | `/api/admin/users` | Listar usuarios (admin) |
| `POST` | `/api/admin/users` | Crear usuario (admin) |
| `PUT` | `/api/admin/users/{id}/toggle` | Pausar/activar usuario (admin) |
| `DELETE` | `/api/admin/users/{id}` | Eliminar usuario (admin) |

## Tests

```bash
cd backend
pytest
```

Corren contra `jobanalyzer_test`, no contra la base real. Un fixture de sesión hace TRUNCATE
antes de empezar, porque varios tests dan por sentado que arrancan de cero y sin eso la
segunda corrida falla con 400 "email ya registrado".

## Notas

- El backend usa SQLAlchemy en modo async con aiosqlite. Los modelos no usan tipos del dialecto de Postgres: `app/db/types.py` define un `GUID` y un `JSONField` que compilan en los dos motores, así que volver a Postgres es cambiar `DATABASE_URL` y nada más.
- `GUID` acepta strings además de `uuid.UUID` a propósito: media app compara contra el `sub` del JWT, que viene como string, y el tipo genérico de SQLAlchemy exige el objeto.
- En SQLite las foreign keys vienen desactivadas: `app/db/session.py` las prende por conexión, junto con el modo WAL.
- **El modelo de Groq se cae sin aviso.** `llama-3.3-70b-versatile` fue dado de baja y rompió el análisis en silencio (502). Por eso ahora es `GROQ_MODEL` en el `.env`. Para ver los vivos: `Groq(api_key=...).models.list()`.
- El usuario administrador no se crea desde la UI: marcá `is_admin = true` directamente en la base o creá uno desde otro admin.
- `/api/*` nunca se cachea en el service worker: son datos personales con token, y una respuesta vieja sería peor que un error.
- Las respuestas del LLM se esperan en JSON estricto; si el modelo devuelve algo inválido, la API responde un error claro en lugar de datos corruptos.
