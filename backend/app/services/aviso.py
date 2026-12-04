"""Aviso por correo cuando una empresa muestra interés en una postulación.

Sale de la propia cuenta de Gmail hacia vos mismo. Nunca se le escribe a una
empresa: las respuestas las manda Rodrigo.
"""
import base64
from email.message import EmailMessage

import httpx

from app.core.config import settings
from app.services.career_ops import Cambio

# Estados de career-ops que merecen aviso. Un rechazo solo actualiza el tracker.
QUE_PASO = {
    "interview": "quiere entrevistarte",
    "responded": "respondió tu postulación y quiere conocerte",
    "assessment": "te mandó una prueba técnica",
    "offer": "te hizo una oferta",
}


def avisables(cambios: list[Cambio]) -> list[Cambio]:
    """Solo cambios reales: una postulación recién importada no dispara aviso."""
    return [c for c in cambios if c.antes is not None and c.estado_career_ops.lower() in QUE_PASO]


def armar(c: Cambio, nota: str | None) -> EmailMessage:
    msg = EmailMessage()
    msg["To"] = settings.AVISO_EMAIL
    msg["Subject"] = f"{c.empresa} {QUE_PASO[c.estado_career_ops.lower()]} ({c.puesto})"
    msg.set_content(
        f"{c.empresa} {QUE_PASO[c.estado_career_ops.lower()]}.\n\n"
        f"Puesto: {c.puesto}\n"
        f"Estado: {c.antes} -> {c.estado_career_ops}\n"
        + (f"Correo: {nota}\n" if nota else "")
        + "\nLa respuesta la mandás vos desde tu bandeja."
        + (f" Detalle en JobAnalyzer:\n{settings.APP_URL}\n" if settings.APP_URL else "\n")
    )
    return msg


def enviar(msg: EmailMessage) -> None:
    token = httpx.post("https://oauth2.googleapis.com/token", data={
        "client_id": settings.GMAIL_CLIENT_ID,
        "client_secret": settings.GMAIL_CLIENT_SECRET,
        "refresh_token": settings.GMAIL_REFRESH_TOKEN,
        "grant_type": "refresh_token",
    }, timeout=20).raise_for_status().json()["access_token"]
    crudo = base64.urlsafe_b64encode(msg.as_bytes()).decode()
    httpx.post(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        headers={"Authorization": f"Bearer {token}"}, json={"raw": crudo}, timeout=20,
    ).raise_for_status()
