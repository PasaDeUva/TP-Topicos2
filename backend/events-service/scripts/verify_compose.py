"""Verificación de caja negra de events-service sobre Compose aislado.

Escenarios AISLADOS de events-service: ejercitan solo endpoints y reglas propias
del servicio. Identity interviene únicamente como emisor de tokens (el arnés
registra las cuentas); no se valida ninguna orquestación con compras-service,
eso vive en backend/suite-e2e-backend/.

Escenarios:
1. Catálogo público: listar y consultar eventos sin credenciales; id inexistente 404.
2. Escritura protegida: sin token 401, rol cliente 403, owner_id ajeno 403.
3. Propiedad y baja lógica: otro organizador recibe 404 al editar/borrar; el dueño
   edita (200) y la baja deja el evento con activo=false.
4. Inventario y reservas: disponibilidad inicial = cupo, reserva descuenta,
   idempotencia de reserva, confirmación, liberación y conflictos 409.
"""

import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "suite-e2e-backend"))

from harness import E2EContext, run_scenarios  # noqa: E402


def catalogo_publico(ctx: E2EContext):
    event = ctx.ensure_event()
    listado = ctx.request("events", "GET", "/eventos")
    assert any(item["id"] == event["id"] for item in listado)
    detalle = ctx.request("events", "GET", f"/eventos/{event['id']}")
    assert detalle["id"] == event["id"]
    assert detalle["ciudad"] == "Córdoba"
    assert detalle["provincia"] == "Córdoba"
    catalogo = ctx.request(
        "events", "GET", "/eventos/catalogo?ciudad=C%C3%B3rdoba&tamano=100"
    )
    assert any(
        item["id"] == event["id"]
        and item["venue"] == "Test venue"
        and "cupo" not in item["modalidades"][0]
        and "precio" not in item["modalidades"][0]
        and "sectores" not in item["modalidades"][1]
        for item in catalogo["eventos"]
    )
    ctx.request("events", "GET", f"/eventos/{uuid.uuid4()}", expected=404)


def escritura_protegida(ctx: E2EContext):
    ctx.ensure_users()
    payload = ctx.build_event_payload()
    organizer = ctx.state["organizer_tokens"]["access_token"]
    customer = ctx.state["customer_tokens"]["access_token"]

    ctx.request("events", "POST", "/eventos", payload, expected=401)
    ctx.request("events", "POST", "/eventos", payload, token=customer, expected=403)
    ajeno = {**payload, "owner_id": ctx.state["other_organizer_id"]}
    ctx.request("events", "POST", "/eventos", ajeno, token=organizer, expected=403)


def propiedad_y_baja_logica(ctx: E2EContext):
    event = ctx.ensure_event()
    payload = ctx.state["event_payload"]
    owner = ctx.state["organizer_tokens"]["access_token"]
    other = ctx.state["other_tokens"]["access_token"]
    path = f"/eventos/{event['id']}"

    assert event["owner_id"] == ctx.state["organizer_id"]
    ctx.request("events", "PUT", path, payload, token=other, expected=404)
    ctx.request("events", "DELETE", path, token=other, expected=404)
    ctx.request("events", "PUT", path, payload, token=owner, expected=200)

    temporal = ctx.create_event()
    baja = ctx.request(
        "events", "DELETE", f"/eventos/{temporal['id']}", token=owner, expected=200
    )
    assert baja["activo"] is False
    catalogo = ctx.request("events", "GET", "/eventos/catalogo?tamano=100")
    assert all(item["id"] != temporal["id"] for item in catalogo["eventos"])


def inventario_y_reservas(ctx: E2EContext):
    event = ctx.create_event(cupo=10)
    base = f"/eventos/{event['id']}/modalidades/{event['modalidades'][0]['id']}"
    svc_headers = {
        "X-Service-Id": "purchases",
        "X-Service-Token": ctx.reservations_secret,
    }

    def disponibles() -> int:
        return ctx.request("events", "GET", f"{base}/disponibilidad")["disponibles"]

    assert disponibles() == 10

    ctx.request("events", "POST", f"{base}/reservas", {}, expected=401)

    clave = {"Idempotency-Key": f"reserva-{uuid.uuid4().hex[:8]}"}
    reserva = ctx.request(
        "events",
        "POST",
        f"{base}/reservas",
        {},
        headers={**svc_headers, **clave},
        expected=201,
    )["reserva_id"]
    assert disponibles() == 9

    repetida = ctx.request(
        "events",
        "POST",
        f"{base}/reservas",
        {},
        headers={**svc_headers, **clave},
        expected=200,
    )
    assert repetida["reserva_id"] == reserva
    assert disponibles() == 9

    confirmada = ctx.request(
        "events",
        "POST",
        f"{base}/reservas/{reserva}/confirmar",
        headers=svc_headers,
        expected=200,
    )
    assert confirmada["status"] == "confirmada"
    ctx.request(
        "events",
        "DELETE",
        f"{base}/reservas/{reserva}",
        headers=svc_headers,
        expected=409,
    )

    otra = ctx.request(
        "events",
        "POST",
        f"{base}/reservas",
        {},
        headers=svc_headers,
        expected=201,
    )
    assert disponibles() == 8
    liberada = ctx.request(
        "events",
        "DELETE",
        f"{base}/reservas/{otra['reserva_id']}",
        headers=svc_headers,
        expected=200,
    )
    assert liberada["status"] == "liberada"
    assert disponibles() == 9

    ctx.request(
        "events",
        "POST",
        f"/eventos/{uuid.uuid4()}/modalidades/{uuid.uuid4()}/reservas",
        {},
        headers=svc_headers,
        expected=404,
    )


def cache_redis_y_fallback(ctx: E2EContext):
    ctx.ensure_users()
    owner = ctx.state["organizer_tokens"]["access_token"]
    ctx.compose("up", "-d", "--wait", "redis")

    base_payload = {
        **ctx.build_event_payload(),
        "nombre": "Cache Mendoza",
        "ciudad": "Mendoza",
        "provincia": "Mendoza",
    }
    creado = ctx.request(
        "events", "POST", "/eventos", base_payload, token=owner, expected=201
    )

    cat1 = ctx.request("events", "GET", "/eventos/catalogo?ciudad=Mendoza")
    assert [e["nombre"] for e in cat1["eventos"]] == ["Cache Mendoza"]

    keys_raw = (
        ctx.compose(
            "exec",
            "-T",
            "redis",
            "redis-cli",
            "KEYS",
            "eventos:catalogo:v[0-9]*:*",
            capture=True,
        )
        or ""
    )
    keys = [k.strip() for k in keys_raw.splitlines() if k.strip()]
    matches = []
    for key in keys:
        value = (
            ctx.compose("exec", "-T", "redis", "redis-cli", "GET", key, capture=True)
            or ""
        )
        if creado["id"] in value:
            matches.append((key, value))
    assert len(matches) == 1, (
        f"expected cached Mendoza catalog entry, got {len(matches)}"
    )
    cache_key, cached_val = matches[0]
    pttl_raw = (
        ctx.compose("exec", "-T", "redis", "redis-cli", "PTTL", cache_key, capture=True)
        or "0"
    )
    pttl = int(pttl_raw)
    assert 0 < pttl <= 60000, f"unexpected PTTL={pttl} for key={cache_key}"
    assert "Cache Mendoza" in cached_val
    assert "cupo" not in cached_val
    assert "precio" not in cached_val
    assert "asientos" not in cached_val

    ctx.request(
        "events",
        "PUT",
        f"/eventos/{creado['id']}",
        {**base_payload, "nombre": "Cache Mendoza Editado"},
        token=owner,
        expected=200,
    )
    version = int(
        ctx.compose(
            "exec",
            "-T",
            "redis",
            "redis-cli",
            "GET",
            "eventos:catalogo:version",
            capture=True,
        )
        or "0"
    )
    assert version >= 1
    cat2 = ctx.request("events", "GET", "/eventos/catalogo?ciudad=Mendoza")
    assert [e["nombre"] for e in cat2["eventos"]] == ["Cache Mendoza Editado"]

    # Fallback ante caída de Redis: lecturas y escrituras siguen operando con PostgreSQL
    ctx.compose("stop", "redis")
    cat_fallback = ctx.request("events", "GET", "/eventos/catalogo?ciudad=Mendoza")
    assert [e["nombre"] for e in cat_fallback["eventos"]] == ["Cache Mendoza Editado"]
    baja = ctx.request(
        "events", "DELETE", f"/eventos/{creado['id']}", token=owner, expected=200
    )
    assert baja["activo"] is False
    cat_sin_baja = ctx.request("events", "GET", "/eventos/catalogo?ciudad=Mendoza")
    assert cat_sin_baja["eventos"] == []
    ctx.compose("start", "redis")


SCENARIOS = [
    ("catalogo_publico", catalogo_publico),
    ("escritura_protegida", escritura_protegida),
    ("propiedad_y_baja_logica", propiedad_y_baja_logica),
    ("inventario_y_reservas", inventario_y_reservas),
    ("cache_redis_y_fallback", cache_redis_y_fallback),
]

if __name__ == "__main__":
    sys.exit(run_scenarios("events-service Compose verification", SCENARIOS))
