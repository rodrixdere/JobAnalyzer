"""Tests del cálculo del match score y del lector de ofertas por link.

No tocan la base ni el LLM: son la lógica pura que decide el número que ve el
usuario, así que tienen que poder correrse siempre.
"""
import pytest

from app.services.llm import (
    score_from_breakdown,
    _normalize_breakdown,
    _years_from_text,
    _es_logistica,
    apply_scoring_rules,
)
from app.services.job_fetch import extract_text, _assert_public_url, _preview, JobFetchError, WALL_MARKERS, MIN_TEXT_LEN


def item(kind="nice", weight=3, status="met", requirement="req", years_required=None,
         category="skill"):
    return {
        "requirement": requirement,
        "kind": kind,
        "weight": weight,
        "status": status,
        "evidence": "",
        "years_required": years_required,
        "category": category,
    }


def anios(n, status="missing", weight=3, kind="must"):
    return item(kind=kind, weight=weight, status=status, category="seniority",
                requirement=f"{n} años de experiencia", years_required=n)


def logistica(status="missing", weight=3, kind="must", requirement="Trabajo presencial en Escazú"):
    return item(kind=kind, weight=weight, status=status, category="logistics",
                requirement=requirement)


class TestScoreFromBreakdown:
    def test_todo_cumplido_da_100(self):
        assert score_from_breakdown([item(weight=5), item(weight=2)]) == 100

    def test_nada_cumplido_da_0(self):
        assert score_from_breakdown([item(status="missing")]) == 0

    def test_parcial_vale_la_mitad(self):
        assert score_from_breakdown([item(status="partial")]) == 50

    def test_pondera_por_peso(self):
        # Cumple el de peso 4, no el de peso 1: 4/5 = 80.
        breakdown = [item(weight=4, status="met"), item(weight=1, status="missing")]
        assert score_from_breakdown(breakdown) == 80

    def test_breakdown_vacio_no_explota(self):
        assert score_from_breakdown([]) == 0

    def test_must_faltante_no_topea_el_puntaje(self):
        # El excluyente faltante resta su peso y se avisa aparte, pero no corta el número.
        breakdown = [item(kind="must", weight=5, status="missing")]
        breakdown += [item(weight=5, status="met") for _ in range(9)]
        assert score_from_breakdown(breakdown) == 90

    def test_must_cumplido_no_topea(self):
        assert score_from_breakdown([item(kind="must", status="met")]) == 100

    def test_must_parcial_no_topea(self):
        # "A medias" no es "no cumple": baja el puntaje pero no activa el tope.
        breakdown = [item(kind="must", weight=1, status="partial")]
        breakdown += [item(weight=9, status="met")]
        assert score_from_breakdown(breakdown) == 95

    def test_ignora_los_requisitos_que_no_cuentan(self):
        # El que no cuenta no resta ni diluye: el 100 sale solo del que sí cuenta.
        breakdown = [item(weight=5, status="met")]
        breakdown += [dict(anios(2), counts=False)]
        assert score_from_breakdown(breakdown) == 100


class TestReglasDePuntaje:
    def test_pocos_anios_no_pesan(self):
        # Pide 2 años y no los tiene: antes bajaba el puntaje, ahora no cuenta.
        breakdown = apply_scoring_rules([item(weight=5, status="met"), anios(2)])
        assert breakdown[1]["counts"] is False
        assert score_from_breakdown(breakdown) == 100

    def test_cuatro_anios_si_pesan_cuando_falta_algo_mas(self):
        breakdown = apply_scoring_rules([
            item(weight=5, status="met"),
            item(weight=5, status="missing"),
            anios(4, weight=5),
        ])
        assert breakdown[2]["counts"] is True
        assert score_from_breakdown(breakdown) == 33

    def test_cuatro_anios_no_pesan_si_el_resto_es_ideal(self):
        breakdown = apply_scoring_rules([item(weight=5, status="met"), anios(5)])
        assert breakdown[1]["counts"] is False
        assert score_from_breakdown(breakdown) == 100

    def test_un_excluyente_faltante_rompe_lo_ideal(self):
        # Le falta un excluyente que no son años, así que los 6 vuelven a pesar.
        breakdown = apply_scoring_rules([
            item(kind="must", weight=1, status="missing"),
            item(weight=9, status="met"),
            anios(6, weight=5),
        ])
        assert breakdown[2]["counts"] is True

    def test_si_lo_unico_que_pide_son_anios_esos_cuentan(self):
        # Sin nada más en el desglose el puntaje no puede quedar sin divisor.
        breakdown = apply_scoring_rules([anios(2, status="partial")])
        assert breakdown[0]["counts"] is True
        assert score_from_breakdown(breakdown) == 50

    def test_la_logistica_nunca_cuenta(self):
        # Que el CV no diga desde dónde puede trabajar no es un hueco de habilidad.
        breakdown = apply_scoring_rules([item(weight=5, status="met"), logistica()])
        assert breakdown[1]["counts"] is False
        assert score_from_breakdown(breakdown) == 100

    def test_la_logistica_tampoco_cuenta_cumplida(self):
        # No suma ni resta: simplemente no es parte del número.
        breakdown = apply_scoring_rules([
            item(weight=5, status="missing"),
            logistica(status="met", weight=5),
        ])
        assert score_from_breakdown(breakdown) == 0

    def test_la_logistica_no_bloquea_el_perfil_ideal(self):
        # Un excluyente de logística sin cumplir no puede reactivar el peso de los años.
        breakdown = apply_scoring_rules([
            item(weight=5, status="met"),
            logistica(weight=5),
            anios(6, weight=5),
        ])
        assert breakdown[2]["counts"] is False

    def test_si_todo_es_logistica_y_anios_cuenta_todo(self):
        breakdown = apply_scoring_rules([logistica(status="met"), anios(2, status="met")])
        assert all(i["counts"] for i in breakdown)
        assert score_from_breakdown(breakdown) == 100


class TestLogisticaEnElTexto:
    @pytest.mark.parametrize("texto", [
        "Comfort working on-site in Escazú",
        "Trabajo presencial en Heredia",
        "Hybrid, 2 days per week from the office",
        "Modalidad híbrida",
        "Willing to relocate to Heredia",
        "Must overlap with US Eastern time zone",
        "Turnos rotativos 24/7",
        "Disponibilidad inmediata",
        "Based in Costa Rica",
    ])
    def test_reconoce_donde_y_cuando_se_trabaja(self, texto):
        assert _es_logistica(texto)

    @pytest.mark.parametrize("texto", [
        "React", "Python", "Golang", "Kubernetes", "SQL Server", "Diseño de APIs REST",
    ])
    def test_no_confunde_una_habilidad_con_logistica(self, texto):
        assert not _es_logistica(texto)

    def test_el_respaldo_pisa_una_habilidad_mal_clasificada(self):
        # Si el modelo la manda como skill pero el texto es logística, gana el texto:
        # que la movilidad reste puntos es el error que la regla viene a sacar.
        crudo = {"requirement": "Comfort working on-site in Escazú", "kind": "must",
                 "weight": 3, "status": "missing", "evidence": "", "category": "skill"}
        assert _normalize_breakdown([crudo])[0]["category"] == "logistics"


class TestAniosEnElTexto:
    @pytest.mark.parametrize("texto,esperado", [
        ("3 años de experiencia", 3),
        ("2+ years of professional experience", 2),
        ("Mínimo 5 años de experiencia comprobable", 5),
        ("At least 4 years working in software development", 4),
    ])
    def test_reconoce_la_antiguedad_sola(self, texto, esperado):
        assert _years_from_text(texto) == esperado

    @pytest.mark.parametrize("texto", [
        "3 años de React",
        "2 years with Kubernetes",
        "React 19",
        "Inglés C1",
    ])
    def test_no_confunde_la_tecnologia_con_antiguedad(self, texto):
        # Si queda algo más que años, el requisito no es de antigüedad.
        assert _years_from_text(texto) is None


class TestNormalizeBreakdown:
    def test_descarta_items_sin_requisito(self):
        assert _normalize_breakdown([{"kind": "must"}, "texto suelto", None]) == []

    def test_no_es_lista_devuelve_vacio(self):
        assert _normalize_breakdown({"requirement": "x"}) == []

    def test_acota_el_peso_al_rango(self):
        assert _normalize_breakdown([item(weight=99)])[0]["weight"] == 5
        assert _normalize_breakdown([item(weight=-3)])[0]["weight"] == 1

    def test_peso_no_numerico_cae_al_default(self):
        assert _normalize_breakdown([item(weight="mucho")])[0]["weight"] == 3

    def test_saca_los_anios_del_texto_si_el_modelo_no_los_manda(self):
        crudo = {"requirement": "2 años de experiencia", "kind": "must",
                 "weight": 4, "status": "missing", "evidence": ""}
        assert _normalize_breakdown([crudo])[0]["years_required"] == 2

    def test_anios_no_numericos_caen_a_none(self):
        assert _normalize_breakdown([item(years_required="tres")])[0]["years_required"] is None

    def test_valores_invalidos_caen_a_lo_conservador(self):
        clean = _normalize_breakdown([item(kind="inventado", status="inventado")])[0]
        assert clean["kind"] == "nice"
        assert clean["status"] == "missing"


class TestExtractText:
    def test_saca_ruido_y_deja_la_descripcion(self):
        html = """<html><body>
            <nav>Inicio Empleos</nav>
            <script>var tracking = 1</script>
            <style>.x{color:red}</style>
            <div class="job-description">
              <p>Buscamos backend Python con experiencia en FastAPI y PostgreSQL.</p>
              <p>Trabajo remoto para toda LATAM, contrato full time por tiempo indefinido.</p>
            </div>
            <footer>Todos los derechos reservados</footer>
        </body></html>"""
        text = extract_text(html)
        assert "FastAPI" in text
        assert "tracking" not in text
        assert "Inicio Empleos" not in text
        assert "derechos reservados" not in text

    def test_html_roto_no_explota(self):
        # lxml es tolerante: no tiene que tirar excepción, a lo sumo texto corto.
        assert isinstance(extract_text("<div><p>hola"), str)


class TestUrlGuard:
    @pytest.mark.parametrize("url", [
        "http://127.0.0.1:8000/oferta",
        "http://192.168.1.10/oferta",
        "http://10.0.0.5/oferta",
        "http://localhost:8787/",
    ])
    def test_rechaza_direcciones_internas(self, url):
        with pytest.raises(JobFetchError):
            _assert_public_url(url)

    @pytest.mark.parametrize("url", [
        "file:///etc/passwd",
        "ftp://ejemplo.com/x",
        "javascript:alert(1)",
    ])
    def test_rechaza_esquemas_que_no_son_http(self, url):
        with pytest.raises(JobFetchError):
            _assert_public_url(url)

    def test_dominio_inexistente_da_error_claro(self):
        with pytest.raises(JobFetchError, match="resolver"):
            _assert_public_url("https://este-dominio-no-existe-jamas-12345.com/x")


class TestPreview:
    def test_muestra_el_principio_de_lo_leido(self):
        p = _preview("Buscamos   un\n\ndesarrollador Python")
        # Colapsa espacios y saltos para que el error se lea en una línea.
        assert "Buscamos un desarrollador Python" in p

    def test_texto_vacio_no_agrega_ruido(self):
        assert _preview("") == ""


class TestWallMarkers:
    def test_los_marcadores_estan_en_minusculas(self):
        # La comparación se hace sobre text.lower(); uno en mayúsculas no matchea nunca.
        assert all(m == m.lower() for m in WALL_MARKERS)

    def test_el_minimo_no_deja_pasar_un_aviso_de_cookies(self):
        # Un banner típico ronda los 300 caracteres: tiene que quedar por debajo.
        assert MIN_TEXT_LEN > 300
