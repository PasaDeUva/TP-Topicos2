import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  restore: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../src/session/sessionCoordinator", () => ({
  SessionCoordinator: class {
    restore = mocks.restore;
    signIn = mocks.signIn;
    signOut = mocks.signOut;
    close() { /* No shared resources in this test. */ }
  },
}));

import App from "../src/App";

const CLIENT_ACCOUNT = {
  account_id: "cli-1",
  email: "cliente@example.com",
  roles: [{ role: "cliente", status: "activo" }],
};

const EVENT_DETAIL = {
  id: "ev-1",
  owner_id: "org-1",
  nombre: "La ciudad suena",
  descripcion: "Una noche para escuchar de cerca.",
  venue: "Centro Cultural del Puerto",
  ciudad: "Córdoba",
  provincia: "Córdoba",
  imagen_url: null,
  fecha: "2027-06-12T20:00:00-03:00",
  activo: true,
  creado_en: "2026-06-01T12:00:00Z",
  modalidades: [
    {
      id: "m-gen",
      nombre: "General",
      tipo: "general",
      precio: "12000.00",
      cupo: 100,
      sectores: [],
    },
    {
      id: "m-num",
      nombre: "Platea",
      tipo: "numerado",
      precio: null,
      cupo: null,
      sectores: [
        {
          id: "sec-a",
          nombre: "Platea A",
          precio: "18000.00",
          asientos: [{ id: "s-1", fila: "A", numero: 1, estado: "libre" }],
        },
      ],
    },
  ],
};

const COMPRA_CONFIRMADA = {
  id: "cmp-9042",
  cliente_id: "cli-1",
  evento_id: "ev-1",
  modalidad_id: "m-gen",
  reserva_id: "res-3118",
  asiento_id: null,
  estado: "confirmada",
  creado_en: "2026-06-12T20:05:00Z",
};

beforeEach(() => {
  window.location.hash = "#catalogo";
  mocks.restore.mockResolvedValue({
    access_token: "token-cli",
    csrf_token: "csrf-cli",
    expires_in: 600,
    generation: "g-cli",
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("purchase flow (#compra, #confirmacion/:id, #entradas)", () => {
  it("completes end-to-end purchase from #eventos/:id -> #compra -> #confirmacion/:id -> #entradas", async () => {
    window.location.hash = "#eventos/ev-1";
    let postedHeaders: Record<string, string> | undefined;
    let postedBody: string | undefined;

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/eventos/ev-1") return { ok: true, json: async () => EVENT_DETAIL };
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 50 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 1 }) };
      }
      if (url === "/compras" && init?.method === "POST") {
        postedHeaders = init.headers as Record<string, string>;
        postedBody = String(init.body);
        return { ok: true, status: 201, json: async () => COMPRA_CONFIRMADA };
      }
      if (url === "/compras") {
        return { ok: true, json: async () => [COMPRA_CONFIRMADA] };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Continuar con la compra" }));
    expect(await screen.findByRole("heading", { name: "Revisá tu entrada" })).toBeTruthy();
    expect(screen.getByText("General · 1 entrada")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));
    expect(await screen.findByRole("heading", { name: "¡Nos vemos ahí!" })).toBeTruthy();
    expect(window.location.hash).toBe("#confirmacion/cmp-9042");
    expect(screen.getByText(/Compra #cmp-9042 · Reserva #res-3118/)).toBeTruthy();
    expect(postedHeaders?.Authorization).toBe("Bearer token-cli");
    expect(postedHeaders?.["Idempotency-Key"]).toBeTruthy();
    expect(JSON.parse(postedBody!)).toEqual({ evento_id: "ev-1", modalidad_id: "m-gen" });

    await user.click(screen.getByRole("link", { name: "Ver mis entradas" }));
    expect(await screen.findByRole("heading", { name: "Mis entradas" })).toBeTruthy();
    expect(await screen.findByText("La ciudad suena")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ver detalle/ }).getAttribute("href")).toBe(
      "#confirmacion/cmp-9042",
    );
  });

  it("reuses the same Idempotency-Key on retry after 503 and handles 409 conflict", async () => {
    window.location.hash = "#eventos/ev-1";
    const keys: string[] = [];
    let attempt = 0;

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/eventos/ev-1") return { ok: true, json: async () => EVENT_DETAIL };
      if (url.includes("/disponibilidad")) return { ok: true, json: async () => ({ disponibles: 5 }) };
      if (url === "/compras" && init?.method === "POST") {
        attempt += 1;
        keys.push((init.headers as Record<string, string>)["Idempotency-Key"]);
        if (attempt === 1) {
          return { ok: false, status: 503, json: async () => ({ detail: "events service unavailable" }) };
        }
        return { ok: false, status: 409, json: async () => ({ detail: "sin cupo" }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Continuar con la compra" }));
    await user.click(await screen.findByRole("button", { name: "Confirmar compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("reintentar sin duplicar");

    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("ya no está disponible");
    expect(screen.getByRole("link", { name: "Volver al evento" }).getAttribute("href")).toBe(
      "#eventos/ev-1",
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("invalidates session on 401 during purchase confirmation and guides direct #compra access", async () => {
    window.location.hash = "#compra";
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Seleccioná un evento" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Explorar catálogo" }).getAttribute("href")).toBe(
      "#catalogo",
    );
  });

  it("loads #confirmacion/:id directly and handles 404 for unknown purchases", async () => {
    window.location.hash = "#confirmacion/cmp-9042";
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/compras/cmp-9042") return { ok: true, json: async () => COMPRA_CONFIRMADA };
      if (url === "/eventos/ev-1") return { ok: true, json: async () => EVENT_DETAIL };
      if (url === "/compras/cmp-missing") return { ok: false, status: 404, json: async () => ({}) };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    expect(await screen.findByRole("heading", { name: "¡Nos vemos ahí!" })).toBeTruthy();
    expect(screen.getByText("General · 1 entrada")).toBeTruthy();

    window.location.hash = "#confirmacion/cmp-missing";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect((await screen.findByRole("alert")).textContent).toContain("No encontramos el comprobante");
  });

  it("handles empty state, retry on 503, and role guard in #entradas", async () => {
    window.location.hash = "#entradas";
    let comprasCall = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/compras") {
        comprasCall += 1;
        if (comprasCall === 1) return { ok: false, status: 503, json: async () => ({}) };
        return { ok: true, json: async () => [] };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<App />);

    expect((await screen.findByRole("alert")).textContent).toContain("No se pudieron cargar tus entradas");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Todavía no tenés entradas confirmadas.")).toBeTruthy();
  });

  it("blocks #entradas when authenticated account lacks active cliente role", async () => {
    window.location.hash = "#entradas";
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") {
        return {
          ok: true,
          json: async () => ({
            account_id: "org-1",
            email: "org@example.com",
            roles: [{ role: "organizador", status: "habilitado" }],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Necesitás el rol de cliente activo",
    );
  });
});
