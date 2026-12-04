import asyncio
import json
import re

import groq

from app.core.config import settings
from groq import AsyncGroq

class NoRequirementsFound(ValueError):
    """El modelo respondió bien pero no halló requisitos evaluables.

    Se separa de los otros ValueError porque la causa casi nunca es el modelo:
    es que el texto que le llegó no era una oferta. El router lo traduce a un
    422 con explicación en vez de a un 502 "falló el LLM".
    """


# Cuánto suma cada requisito según cómo lo cumplís.
STATUS_FACTOR = {"met": 1.0, "partial": 0.5, "missing": 0.0}

# El puntaje solo castiga lo que no sabés hacer. Dos renglones que aparecen en
# casi toda oferta no son habilidades y por eso no restan:
#
# - "seniority", los años pedidos. Es una costumbre del aviso, y un perfil junior
#   quedaría hundido en todas por ese solo renglón. Cuenta únicamente cuando
#   piden bastantes años, y ni siquiera entonces si en todo lo demás ya calza.
# - "logistics", dónde y cuándo se trabaja: presencial, híbrido, mudarse, viajar,
#   zona horaria, turnos, disponibilidad. Eso se acepta o no se acepta, no se
#   sabe ni se deja de saber, así que no tiene por qué mover el número.
#
# Todo lo demás es "skill" y sí resta.
CATEGORIAS = ("skill", "seniority", "logistics")
ANIOS_QUE_PESAN = 4
PERFIL_IDEAL = 85

# Groq a veces devuelve JSON roto o un desglose de uno o dos requisitos para una
# oferta que tiene diez. Cualquiera de las dos cosas se reintenta.
INTENTOS = 3
MIN_REQUISITOS = 3


def build_analysis_prompt(profile: dict, job_text: str) -> str:
    return f"""
Eres un analizador experto de ofertas de trabajo. Analiza la compatibilidad entre el perfil del usuario y la oferta de trabajo.

PERFIL DEL USUARIO:
Skills: {", ".join(profile["skills"])}
Experiencia: {json.dumps(profile["experience"], ensure_ascii=False)}
Educacion: {json.dumps(profile.get("education", []), ensure_ascii=False)}
Idiomas: {", ".join(profile.get("languages", []))}
Proyectos: {json.dumps(profile.get("projects", []), ensure_ascii=False)}

OFERTA DE TRABAJO:
{job_text}

Descomponé la oferta en requisitos concretos y evaluá cada uno por separado contra el perfil.

Reglas para el desglose:
- Un requisito por ítem. Nada de agrupar ("React, Vue y Angular" son tres).
- `kind`: "must" si la oferta lo pide como excluyente, "nice" si es deseable u opcional.
- `weight`: 1 a 5, qué tan central es ese requisito para el puesto.
- `status`: "met" si el perfil lo cumple con evidencia, "partial" si lo cumple a medias
  (tecnología parecida pero no la misma, uso superficial), "missing" si no hay nada.
- `years_required`: si el requisito pide una cantidad de años, ese número. Si no, null.
- `category`: "seniority" si el requisito es una cantidad de años de experiencia;
  "logistics" si es sobre dónde o cuándo se trabaja (presencial, híbrido, remoto, mudarse,
  viajar, zona horaria, turnos, horario, fecha de inicio, vivir en tal ciudad);
  "skill" para todo lo demás, que es lo que se sabe hacer.
- La antigüedad va siempre en su propio requisito, nunca mezclada con la tecnología.
  "3 años de React" son dos: "React" con `years_required` null, y "3 años de experiencia"
  con `years_required` 3. En los requisitos que no son de antigüedad evaluá solo el dominio
  de lo pedido: cuántos años lleva usándolo no entra ahí.
- `evidence`: de dónde del perfil sale ese veredicto, citando concretamente. Si es "missing",
  explicá qué haría falta. Máximo una oración.
- Entre 5 y 12 requisitos. Si la oferta es vaga, poné los pocos que realmente diga.

Responde ÚNICAMENTE con un JSON válido con esta estructura exacta, sin texto adicional, sin markdown, sin backticks:
{{
    "job_title": "título del puesto o null si no se encuentra",
    "company": "nombre de la empresa o null si no se encuentra",
    "required_skills": ["skill1", "skill2"],
    "matching_skills": ["skill1"],
    "missing_skills": ["skill2"],
    "summary": "resumen breve en español de máximo 2 oraciones",
    "breakdown": [
        {{
            "requirement": "React",
            "kind": "must",
            "weight": 5,
            "years_required": null,
            "category": "skill",
            "status": "met",
            "evidence": "React 19 en Cabinance, con routing, formularios y estado"
        }},
        {{
            "requirement": "3 años de experiencia",
            "kind": "must",
            "weight": 4,
            "years_required": 3,
            "category": "seniority",
            "status": "partial",
            "evidence": "2 años entre proyectos propios y de curso, uno menos de lo pedido"
        }},
        {{
            "requirement": "Trabajo presencial en Escazú",
            "kind": "must",
            "weight": 3,
            "years_required": null,
            "category": "logistics",
            "status": "missing",
            "evidence": "El perfil no dice desde dónde puede trabajar"
        }}
    ],
    "strengths": ["lo que más te acerca al puesto, máximo 3"],
    "blockers": ["lo que más te aleja, máximo 3"]
}}
"""


def score_from_breakdown(breakdown: list[dict]) -> int:
    """El puntaje sale del desglose, no del ojo del LLM.

    Promedio ponderado de los requisitos, donde cada uno aporta según su peso y
    cuánto lo cumplís. Así el número siempre se puede explicar fila por fila.
    Los excluyentes sin cumplir no topean el número: se muestran aparte. Los que
    quedaron marcados `counts: False` no entran ni en el numerador ni en el
    divisor, así que no diluyen al resto.
    """
    total_weight = 0.0
    earned = 0.0

    for item in breakdown:
        if item.get("counts") is False:
            continue
        weight = float(item.get("weight") or 1)
        status = item.get("status", "missing")
        total_weight += weight
        earned += weight * STATUS_FACTOR.get(status, 0.0)

    if total_weight == 0:
        return 0

    return max(0, min(100, round(earned / total_weight * 100)))


def _perfil_ideal(skills: list[dict]) -> bool:
    """Si en todo lo que sí es una habilidad el perfil ya calza, la antigüedad sobra."""
    if not skills:
        return False
    if any(i.get("kind") == "must" and i.get("status") == "missing" for i in skills):
        return False
    return score_from_breakdown(skills) >= PERFIL_IDEAL


def apply_scoring_rules(breakdown: list[dict]) -> list[dict]:
    """Decide qué requisitos entran al puntaje.

    La logística nunca entra. La antigüedad entra solo si piden
    `ANIOS_QUE_PESAN` o más y además falta algo de las habilidades. Se marcan
    con `counts: False` en vez de borrarse: la fila se sigue viendo, solo deja
    de mover el número.
    """
    for item in breakdown:
        item["counts"] = True

    skills = [i for i in breakdown if i.get("category", "skill") == "skill"]
    if not skills:
        # Sin habilidades que mirar no hay nada mejor que puntuar: cuentan todas.
        return breakdown

    ideal = _perfil_ideal(skills)
    for item in breakdown:
        categoria = item.get("category", "skill")
        if categoria == "logistics":
            item["counts"] = False
        elif categoria == "seniority":
            anios = item.get("years_required")
            item["counts"] = anios is not None and anios >= ANIOS_QUE_PESAN and not ideal

    return breakdown


# Cuántos años pide el texto del requisito, y con qué palabras se rellena un
# requisito de antigüedad. Si al sacarle los años y estas palabras no queda nada,
# el requisito era solo antigüedad; si queda algo ("React"), no lo es.
_ANIOS = re.compile(r"(\d+)\s*\+?\s*(?:a\s*)?(?:años?|anos?|years?|yrs?)", re.I)
_RELLENO = re.compile(
    r"\b(m[íi]nimo|minimo|al menos|at least|de|del|of|in|en|un|una|a|the|"
    r"experiencia|experience|profesional|professional|laboral|comprobable|demostrable|"
    r"relevante|relevant|trabajando|working|previa|previous|o m[áa]s|or more|"
    r"puestos? similares?|similar roles?|desarrollo de software|software development)\b",
    re.I,
)


# Frases que solo pueden ser logística. Sirven de respaldo cuando el modelo no
# clasifica, y también pisan un "skill" mal puesto: que la movilidad reste puntos
# es justo el error que esto viene a sacar.
_LOGISTICA = re.compile(
    r"\b(on-?site|onsite|in-?office|presencial|semi-?presencial|h\u00edbrid[oa]|hibrid[oa]|hybrid|"
    r"remote work|trabajo remoto|teletrabajo|work from home|"
    r"relocat|reubicaci|mudar|commut|desplazamiento|"
    r"willing to travel|travel requirement|disponibilidad para viajar|viajar|"
    r"time ?zone|zona horaria|overlap with|"
    r"shift|turnos? rotativ|horario|schedule availability|"
    r"available to start|disponibilidad inmediata|fecha de inicio|start date|"
    r"based in|located in|residir|vivir en|willing to work)",
    re.I,
)


def _es_logistica(requirement: str) -> bool:
    """Si el requisito habla de dónde o cuándo se trabaja, no de qué se sabe hacer."""
    return bool(_LOGISTICA.search(requirement))


def _years_from_text(requirement: str) -> int | None:
    """Respaldo para cuando el modelo no llena `years_required`."""
    encontrado = _ANIOS.search(requirement)
    if not encontrado:
        return None
    resto = _RELLENO.sub(" ", _ANIOS.sub(" ", requirement))
    resto = re.sub(r"[^0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+", " ", resto).strip()
    return int(encontrado.group(1)) if not resto else None


def _normalize_breakdown(raw) -> list[dict]:
    if not isinstance(raw, list):
        return []
    clean = []
    for item in raw:
        if not isinstance(item, dict) or not item.get("requirement"):
            continue
        kind = item.get("kind")
        status = item.get("status")
        try:
            weight = int(item.get("weight", 3))
        except (TypeError, ValueError):
            weight = 3
        requirement = str(item["requirement"])
        try:
            years = int(item["years_required"])
        except (KeyError, TypeError, ValueError):
            years = None
        if years is None:
            years = _years_from_text(requirement)

        categoria = item.get("category")
        if categoria not in CATEGORIAS:
            categoria = None
        if categoria in (None, "skill") and _es_logistica(requirement):
            categoria = "logistics"
        if categoria is None:
            categoria = "seniority" if years is not None else "skill"

        clean.append({
            "requirement": requirement,
            "kind": kind if kind in ("must", "nice") else "nice",
            "weight": max(1, min(5, weight)),
            "status": status if status in STATUS_FACTOR else "missing",
            "evidence": str(item.get("evidence") or ""),
            "years_required": max(0, years) if years is not None else None,
            "category": categoria,
            "counts": True,
        })
    return clean


async def _pedir_analisis(prompt: str, client: AsyncGroq) -> dict:
    """Una llamada al modelo. Todo lo que falle acá se puede reintentar."""
    try:
        response = await client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            response_format={"type": "json_object"},
        )
    except groq.RateLimitError as e:
        raise _Reintentable("Groq está limitando las llamadas, probá en un minuto", espera=20) from e
    except groq.BadRequestError as e:
        # json_validate_failed: el modelo generó JSON inválido y Groq lo rechazó.
        raise _Reintentable(f"El LLM no devolvió JSON válido: {e}") from e

    raw = response.choices[0].message.content.strip()
    try:
        result = json.loads(raw)
    except json.JSONDecodeError:
        raise _Reintentable(f"El LLM no devolvió JSON válido: {raw[:200]}")

    required_keys = [
        "job_title", "company", "required_skills",
        "matching_skills", "missing_skills", "summary", "breakdown"
    ]
    for key in required_keys:
        if key not in result:
            raise _Reintentable(f"El LLM no devolvió el campo requerido: {key}")

    result["breakdown"] = _normalize_breakdown(result["breakdown"])
    return result


class _Reintentable(ValueError):
    def __init__(self, mensaje: str, espera: float = 1):
        super().__init__(mensaje)
        self.espera = espera


async def analyze_job_offer(profile: dict, job_text: str, client: AsyncGroq) -> dict:
    prompt = build_analysis_prompt(profile, job_text)

    mejor = None
    ultimo_error = None
    for _ in range(INTENTOS):
        try:
            result = await _pedir_analisis(prompt, client)
        except _Reintentable as e:
            ultimo_error = e
            await asyncio.sleep(e.espera)
            continue
        except groq.AuthenticationError:
            raise  # la key del usuario es inválida: main.py lo convierte en un 400 que dice qué hacer
        except groq.APIError as e:
            raise ValueError(f"Falló la llamada a Groq: {e}") from e

        # Sin requisitos casi siempre es que el texto no era una oferta: no se reintenta.
        if not result["breakdown"]:
            raise NoRequirementsFound("No se encontraron requisitos evaluables en la oferta")
        if mejor is None or len(result["breakdown"]) > len(mejor["breakdown"]):
            mejor = result
        if len(mejor["breakdown"]) >= MIN_REQUISITOS:
            break

    # Si después de los intentos solo hay un desglose corto, se acepta: hay ofertas
    # que de verdad piden dos cosas.
    if mejor is None:
        raise ValueError(str(ultimo_error))

    apply_scoring_rules(mejor["breakdown"])
    mejor["match_score"] = score_from_breakdown(mejor["breakdown"])
    mejor["strengths"] = [str(s) for s in (mejor.get("strengths") or [])][:3]
    mejor["blockers"] = [str(s) for s in (mejor.get("blockers") or [])][:3]
    return mejor
