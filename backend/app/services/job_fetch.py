import ipaddress
import socket
from urllib.parse import urlparse

import httpx
from lxml import html as lxml_html

MAX_BYTES = 2_000_000
TIMEOUT = 20.0
# 200 era muy permisivo: un muro de login o un aviso de cookies lo pasa de largo
# y después el modelo no encuentra ningún requisito que evaluar.
MIN_TEXT_LEN = 600

# Si el texto extraído es sobre todo esto, no bajamos la oferta sino la pared
# que la tapa. Conviene decirlo en vez de mandárselo al LLM.
WALL_MARKERS = [
    "enable javascript",
    "javascript is disabled",
    "habilitá javascript",
    "habilita javascript",
    "sign in to see",
    "sign in to view",
    "iniciá sesión para ver",
    "inicia sesion para ver",
    "iniciar sesión para ver",
    "create an account to",
    "verify you are human",
    "verificando que eres humano",
    "checking your browser",
    "acceso denegado",
    "access denied",
    "page not found",
    "página no encontrada",
]

# Sin esto el server haría de proxy hacia la red interna de quien lo hostea.
BLOCKED_HOSTS = {"localhost", "metadata.google.internal"}

# Navegador normal: muchos portales de empleo devuelven 403 a clientes sin User-Agent.
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

STRIP_TAGS = ("script", "style", "noscript", "svg", "nav", "footer", "header", "form")

# De más específico a más general: si el portal marca la descripción, usamos eso.
CONTENT_XPATHS = [
    "//*[@class='show-more-less-html__markup']",
    "//*[contains(@class,'jobs-description')]",
    "//*[contains(@class,'job-description')]",
    "//*[contains(@class,'jobDescription')]",
    "//*[@id='jobDescriptionText']",
    "//*[contains(@class,'description__text')]",
    "//article",
    "//main",
    "//body",
]


class JobFetchError(Exception):
    pass


def _assert_public_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise JobFetchError("El link tiene que empezar con http:// o https://")

    host = parsed.hostname
    if not host or host.lower() in BLOCKED_HOSTS:
        raise JobFetchError("Ese host no está permitido")

    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        raise JobFetchError(f"No se pudo resolver el dominio: {host}")

    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise JobFetchError("Ese link apunta a una dirección interna")


def extract_text(raw_html: str) -> str:
    try:
        tree = lxml_html.fromstring(raw_html)
    except Exception:
        raise JobFetchError("No se pudo leer el HTML de la página")

    for tag in STRIP_TAGS:
        for node in tree.xpath(f"//{tag}"):
            node.getparent().remove(node)

    best = ""
    for xpath in CONTENT_XPATHS:
        for node in tree.xpath(xpath):
            text = node.text_content()
            text = "\n".join(line.strip() for line in text.splitlines() if line.strip())
            if len(text) > len(best):
                best = text
        if len(best) >= MIN_TEXT_LEN:
            break

    return best


async def fetch_job_text(url: str) -> str:
    _assert_public_url(url)

    try:
        async with httpx.AsyncClient(
            timeout=TIMEOUT, follow_redirects=True, headers=HEADERS
        ) as http:
            response = await http.get(url)
    except httpx.HTTPError as e:
        raise JobFetchError(f"No se pudo abrir el link: {type(e).__name__}")

    if response.status_code >= 400:
        raise JobFetchError(
            f"La página respondió {response.status_code}. "
            "Muchos portales bloquean la lectura automática: copiá y pegá el texto."
        )

    if len(response.content) > MAX_BYTES:
        raise JobFetchError("La página es demasiado grande")

    text = extract_text(response.text)

    if len(text) < MIN_TEXT_LEN:
        raise JobFetchError(
            f"De esa página solo se pudieron leer {len(text)} caracteres, muy poco "
            "para ser una oferta. Suele pasar cuando la oferta se arma con "
            f"JavaScript. Copiá y pegá el texto.{_preview(text)}"
        )

    lowered = text.lower()
    hit = next((m for m in WALL_MARKERS if m in lowered), None)
    if hit:
        raise JobFetchError(
            "Esa página pide iniciar sesión o bloquea la lectura automática "
            f"(encontré \"{hit}\"), así que lo que se leyó no es la oferta. "
            f"Copiá y pegá el texto.{_preview(text)}"
        )

    return text


def _preview(text: str, n: int = 180) -> str:
    """Muestra qué se leyó de verdad: sin esto el error no se puede diagnosticar."""
    if not text:
        return ""
    snippet = " ".join(text.split())[:n]
    return f'\n\nLo que se leyó empieza así: "{snippet}..."'
