"""Escenario multiservicio: preferencias y recomendaciones personalizadas.

Servicios involucrados: identity-service, events-service y compras-service.

Qué valida:
1. Cliente nuevo (sin preferencias ni compras) recibe `criterio == "proximos"`.
2. Guardar preferencias (`PUT /compras/preferencias`) actualiza `GET /compras/recomendaciones`
   con `criterio == "preferencias"`.
3. Aislamiento entre cuentas: otro cliente no ve preferencias ni historial ajenos.
4. Tras comprar y eliminar preferencias (`DELETE /compras/preferencias`), el cliente
   pasa a recibir `criterio == "historial"`.
"""

import uuid

from harness import E2EContext


def run(ctx: E2EContext):
    event = ctx.ensure_event()
    modalidad_id = event["modalidades"][0]["id"]

    _, customer_a_tokens = ctx.register_user(
        f"rec-a-{uuid.uuid4().hex[:8]}@example.com", "cliente"
    )
    _, customer_b_tokens = ctx.register_user(
        f"rec-b-{uuid.uuid4().hex[:8]}@example.com", "cliente"
    )

    # 1. Cliente nuevo -> proximos
    initial_recs = ctx.request(
        "purchases",
        "GET",
        "/compras/recomendaciones",
        token=customer_a_tokens["access_token"],
        expected=200,
    )
    assert initial_recs["criterio"] == "proximos"
    assert any(ev["id"] == event["id"] for ev in initial_recs["eventos"])

    # 2. Configurar preferencias -> preferencias
    saved_prefs = ctx.request(
        "purchases",
        "PUT",
        "/compras/preferencias",
        {"texto": event["nombre"][:8], "lugar": event.get("ciudad") or "Córdoba"},
        token=customer_a_tokens["access_token"],
        expected=200,
    )
    assert saved_prefs["texto"] == event["nombre"][:8]

    pref_recs = ctx.request(
        "purchases",
        "GET",
        "/compras/recomendaciones",
        token=customer_a_tokens["access_token"],
        expected=200,
    )
    assert pref_recs["criterio"] == "preferencias"

    # 3. Aislamiento en cliente B
    b_prefs = ctx.request(
        "purchases",
        "GET",
        "/compras/preferencias",
        token=customer_b_tokens["access_token"],
        expected=200,
    )
    assert b_prefs["texto"] is None

    b_recs = ctx.request(
        "purchases",
        "GET",
        "/compras/recomendaciones",
        token=customer_b_tokens["access_token"],
        expected=200,
    )
    assert b_recs["criterio"] == "proximos"

    # 4. Compra real + eliminar preferencias -> historial en A, proximos en B
    ctx.request(
        "purchases",
        "POST",
        "/compras",
        {"evento_id": event["id"], "modalidad_id": modalidad_id},
        token=customer_a_tokens["access_token"],
        headers={"Idempotency-Key": f"rec-hist-{uuid.uuid4().hex[:8]}"},
        expected=201,
    )

    ctx.request(
        "purchases",
        "DELETE",
        "/compras/preferencias",
        token=customer_a_tokens["access_token"],
        expected=204,
    )

    hist_recs = ctx.request(
        "purchases",
        "GET",
        "/compras/recomendaciones",
        token=customer_a_tokens["access_token"],
        expected=200,
    )
    assert hist_recs["criterio"] == "historial"

    b_recs_after = ctx.request(
        "purchases",
        "GET",
        "/compras/recomendaciones",
        token=customer_b_tokens["access_token"],
        expected=200,
    )
    assert b_recs_after["criterio"] == "proximos"
