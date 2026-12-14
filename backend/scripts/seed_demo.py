"""Idempotent HTTP seed script for populating demo accounts, events, and purchases."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

DEFAULT_PASSWORD = os.environ.get("SEED_USER_PASSWORD", "seed-password-123")


@dataclass(frozen=True)
class SeedAccount:
    email: str
    role: str
    password: str = DEFAULT_PASSWORD


CLIENT_ACCOUNTS = (
    SeedAccount(email="cliente1@example.com", role="cliente"),
    SeedAccount(email="cliente2@example.com", role="cliente"),
)

ORGANIZER_ACCOUNTS = (
    SeedAccount(email="organizador1@example.com", role="organizador"),
    SeedAccount(email="organizador2@example.com", role="organizador"),
    SeedAccount(email="organizador3@example.com", role="organizador"),
)


def _future_iso(days: int, hour: int = 21) -> str:
    target = datetime.now(timezone.utc) + timedelta(days=days)
    return target.replace(hour=hour, minute=0, second=0, microsecond=0).isoformat()


def _seats(count: int, fila: str = "A") -> list[dict[str, Any]]:
    return [{"fila": fila, "numero": index} for index in range(1, count + 1)]


def build_seed_events() -> list[dict[str, Any]]:
    """Return deterministic demo events covering sold-out, half-sold, and available states."""
    return [
        {
            "organizer": "organizador1@example.com",
            "payload": {
                "nombre": "[Seed] Festival Acústico Córdoba",
                "descripcion": "Ciclo acústico al aire libre con artistas locales.",
                "venue": "Patio Cultural Güemes",
                "ciudad": "Córdoba",
                "provincia": "Córdoba",
                "fecha": _future_iso(days=5, hour=21),
                "modalidades": [
                    {
                        "nombre": "General",
                        "tipo": "general",
                        "precio": "2500.00",
                        "cupo": 4,
                    }
                ],
            },
            "general_purchases": 4,
            "numbered_purchases": 0,
        },
        {
            "organizer": "organizador1@example.com",
            "payload": {
                "nombre": "[Seed] Noche de Jazz en Güemes",
                "descripcion": "Cuarteto de jazz en vivo con sector general y platea.",
                "venue": "Teatro Real",
                "ciudad": "Córdoba",
                "provincia": "Córdoba",
                "fecha": _future_iso(days=10, hour=22),
                "modalidades": [
                    {
                        "nombre": "General",
                        "tipo": "general",
                        "precio": "3000.00",
                        "cupo": 6,
                    },
                    {
                        "nombre": "Platea",
                        "tipo": "numerado",
                        "sectores": [
                            {
                                "nombre": "Platea Central",
                                "precio": "5500.00",
                                "asientos": _seats(4),
                            }
                        ],
                    },
                ],
            },
            "general_purchases": 3,
            "numbered_purchases": 2,
        },
        {
            "organizer": "organizador2@example.com",
            "payload": {
                "nombre": "[Seed] Teatro Independiente Rosario",
                "descripcion": "Obra contemporánea con ubicaciones numeradas.",
                "venue": "Sala Lavardén",
                "ciudad": "Rosario",
                "provincia": "Santa Fe",
                "fecha": _future_iso(days=7, hour=20),
                "modalidades": [
                    {
                        "nombre": "Platea Baja",
                        "tipo": "numerado",
                        "sectores": [
                            {
                                "nombre": "Fila Única",
                                "precio": "4200.00",
                                "asientos": _seats(4),
                            }
                        ],
                    }
                ],
            },
            "general_purchases": 0,
            "numbered_purchases": 4,
        },
        {
            "organizer": "organizador2@example.com",
            "payload": {
                "nombre": "[Seed] Ciclo Electrónico Paraná",
                "descripcion": "Sesión nocturna frente al río.",
                "venue": "Galpón de la Música",
                "ciudad": "Rosario",
                "provincia": "Santa Fe",
                "fecha": _future_iso(days=14, hour=23),
                "modalidades": [
                    {
                        "nombre": "Campo",
                        "tipo": "general",
                        "precio": "4000.00",
                        "cupo": 8,
                    }
                ],
            },
            "general_purchases": 4,
            "numbered_purchases": 0,
        },
        {
            "organizer": "organizador3@example.com",
            "payload": {
                "nombre": "[Seed] Feria Gastronómica Buenos Aires",
                "descripcion": "Foodtrucks, música acústica y puestos artesanales.",
                "venue": "Parque Centenario",
                "ciudad": "Buenos Aires",
                "provincia": "CABA",
                "fecha": _future_iso(days=18, hour=18),
                "modalidades": [
                    {
                        "nombre": "Entrada General",
                        "tipo": "general",
                        "precio": "1800.00",
                        "cupo": 10,
                    }
                ],
            },
            "general_purchases": 0,
            "numbered_purchases": 0,
        },
        {
            "organizer": "organizador3@example.com",
            "payload": {
                "nombre": "[Seed] Concierto Sinfónico Mendoza",
                "descripcion": "Orquesta sinfónica con repertorio clásico y moderno.",
                "venue": "Teatro Independencia",
                "ciudad": "Mendoza",
                "provincia": "Mendoza",
                "fecha": _future_iso(days=25, hour=21),
                "modalidades": [
                    {
                        "nombre": "General",
                        "tipo": "general",
                        "precio": "3500.00",
                        "cupo": 10,
                    },
                    {
                        "nombre": "Palco Numerado",
                        "tipo": "numerado",
                        "sectores": [
                            {
                                "nombre": "Palco Alto",
                                "precio": "7000.00",
                                "asientos": _seats(4),
                            }
                        ],
                    },
                ],
            },
            "general_purchases": 0,
            "numbered_purchases": 0,
        },
    ]


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def login(client: httpx.Client, identity_url: str, email: str, password: str) -> str:
    """Authenticate an account and return its access token."""
    response = client.post(
        f"{identity_url}/auth/login",
        json={"email": email, "password": password},
    )
    response.raise_for_status()
    return response.json()["access_token"]


def ensure_account(
    client: httpx.Client,
    identity_url: str,
    account: SeedAccount,
) -> tuple[str, str]:
    """Register an account if absent and return (account_id, access_token)."""
    reg = client.post(
        f"{identity_url}/auth/register",
        json={
            "email": account.email,
            "password": account.password,
            "role": account.role,
        },
    )
    if reg.status_code not in (201, 409):
        reg.raise_for_status()

    token = login(client, identity_url, account.email, account.password)
    me = client.get(f"{identity_url}/auth/me", headers=_auth_headers(token))
    me.raise_for_status()
    return me.json()["account_id"], token


def enable_organizer(
    client: httpx.Client,
    identity_url: str,
    admin_token: str,
    account_id: str,
) -> None:
    """Enable an organizer account as an active administrator."""
    response = client.patch(
        f"{identity_url}/admin/organizers/{account_id}/status",
        json={"status": "habilitado"},
        headers=_auth_headers(admin_token),
    )
    response.raise_for_status()


def fetch_existing_event_names(client: httpx.Client, events_url: str) -> set[str]:
    """Return all existing event names across all pages of the public catalog."""
    names: set[str] = set()
    page = 1
    while True:
        response = client.get(f"{events_url}/eventos/catalogo", params={"pagina": page})
        response.raise_for_status()
        payload = response.json()
        items = payload.get("eventos", []) if isinstance(payload, dict) else payload
        for item in items:
            if isinstance(item, dict) and "nombre" in item:
                names.add(item["nombre"])
        total_pages = payload.get("total_paginas", 1) if isinstance(payload, dict) else 1
        if page >= total_pages:
            break
        page += 1
    return names


def _purchase_ticket(
    client: httpx.Client,
    purchases_url: str,
    token: str,
    body: dict[str, Any],
    idempotency_key: str,
) -> None:
    response = client.post(
        f"{purchases_url}/compras",
        json=body,
        headers={
            **_auth_headers(token),
            "Idempotency-Key": idempotency_key,
        },
    )
    if response.status_code not in (200, 201):
        response.raise_for_status()


def seed_all() -> None:
    """Populate demo admin, clients, organizers, events, and purchases idempotently."""
    identity_url = os.environ.get("IDENTITY_URL", "http://identity-service:8000").rstrip("/")
    events_url = os.environ.get("EVENTS_URL", "http://events-service:8000").rstrip("/")
    purchases_url = os.environ.get("PURCHASES_URL", "http://compras-service:8000").rstrip("/")
    admin_email = os.environ.get("IDENTITY_ADMIN_EMAIL", "admin@example.com")
    admin_password = os.environ.get("IDENTITY_ADMIN_PASSWORD", "local-admin-password")

    with httpx.Client(timeout=15.0) as client:
        admin_token = login(client, identity_url, admin_email, admin_password)

        client_tokens: list[str] = []
        for account in CLIENT_ACCOUNTS:
            _, token = ensure_account(client, identity_url, account)
            client_tokens.append(token)

        organizer_tokens: dict[str, str] = {}
        for account in ORGANIZER_ACCOUNTS:
            account_id, token = ensure_account(client, identity_url, account)
            enable_organizer(client, identity_url, admin_token, account_id)
            organizer_tokens[account.email] = token

        existing_names = fetch_existing_event_names(client, events_url)
        created_count = 0

        for index, spec in enumerate(build_seed_events(), start=1):
            name = spec["payload"]["nombre"]
            if name in existing_names:
                continue

            org_token = organizer_tokens[spec["organizer"]]
            created = client.post(
                f"{events_url}/eventos",
                json=spec["payload"],
                headers=_auth_headers(org_token),
            )
            created.raise_for_status()
            event = created.json()
            created_count += 1

            general_mod = next(
                (m for m in event["modalidades"] if m["tipo"] == "general"), None
            )
            if general_mod and spec["general_purchases"] > 0:
                for p_idx in range(spec["general_purchases"]):
                    buyer_token = client_tokens[p_idx % len(client_tokens)]
                    _purchase_ticket(
                        client,
                        purchases_url,
                        buyer_token,
                        {"evento_id": event["id"], "modalidad_id": general_mod["id"]},
                        f"seed-ev{index}-gen-{p_idx}",
                    )

            numbered_mod = next(
                (m for m in event["modalidades"] if m["tipo"] == "numerado"), None
            )
            if numbered_mod and spec["numbered_purchases"] > 0:
                seats = [
                    seat
                    for sector in numbered_mod.get("sectores", [])
                    for seat in sector.get("asientos", [])
                ]
                for p_idx, seat in enumerate(seats[: spec["numbered_purchases"]]):
                    buyer_token = client_tokens[p_idx % len(client_tokens)]
                    _purchase_ticket(
                        client,
                        purchases_url,
                        buyer_token,
                        {
                            "evento_id": event["id"],
                            "modalidad_id": numbered_mod["id"],
                            "asiento_id": seat["id"],
                        },
                        f"seed-ev{index}-num-{p_idx}",
                    )

        print(
            f"Seed completado: {len(CLIENT_ACCOUNTS)} clientes, "
            f"{len(ORGANIZER_ACCOUNTS)} organizadores, "
            f"{created_count} eventos nuevos creados."
        )


if __name__ == "__main__":
    seed_all()
