import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";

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

const CATALOG_RESPONSE = {
  eventos: [
    {
      id: "ev-1",
      nombre: "La ciudad suena",
      descripcion: "Música en vivo junto al puerto",
      fecha: "2027-06-12T23:00:00Z",
      ciudad: "Córdoba",
      provincia: "Córdoba",
      venue: "Centro Cultural del Puerto",
      imagen_url: "https://cdn.example.com/suena.jpg",
      modalidades: [
        { id: "m-gen", nombre: "General", tipo: "general" },
        { id: "m-num", nombre: "Platea", tipo: "numerado" },
      ],
    },
    {
      id: "ev-2",
      nombre: "Feria de ideas",
      descripcion: null,
      fecha: "2027-06-20T14:00:00Z",
      ciudad: null,
      provincia: null,
      venue: "Espacio Estación",
      imagen_url: null,
      modalidades: [{ id: "m-2", nombre: "Entrada libre", tipo: "general" }],
    },
  ],
  pagina: 1,
  total_paginas: 2,
};

const DETAIL_RESPONSE = {
  id: "ev-1",
  owner_id: "org-1",
  nombre: "La ciudad suena",
  descripcion: "Música en vivo junto al puerto",
  venue: "Centro Cultural del Puerto",
  ciudad: "Córdoba",
  provincia: "Córdoba",
  imagen_url: null,
  fecha: "2027-06-12T23:00:00Z",
  activo: true,
  creado_en: "2027-01-01T00:00:00Z",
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
          id: "sec-1",
          nombre: "Platea A",
          precio: "18000.00",
          asientos: [
            { id: "s-1", fila: "A", numero: 1, estado: "libre" },
            { id: "s-2", fila: "A", numero: 2, estado: "reservado" },
            { id: "s-3", fila: "A", numero: 3, estado: "vendido" },
          ],
        },
      ],
    },
  ],
};

beforeEach(() => {
  window.location.hash = "";
  mocks.restore.mockRejectedValue({ status: 401 });
  mocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  window.location.hash = "";
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("public catalog, detail and protected navigation", () => {
  it("renders #catalogo as default home with descriptive fields only and image fallback", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => CATALOG_RESPONSE,
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByRole("heading", { name: "La ciudad suena" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Feria de ideas" })).toBeTruthy();
    expect(screen.getByText(/Córdoba, Córdoba · Centro Cultural del Puerto/)).toBeTruthy();
    expect(screen.getByText(/Ubicación sin especificar · Espacio Estación/)).toBeTruthy();
    const suenaCard = screen.getByRole("heading", { name: "La ciudad suena" }).closest("a")!;
    expect(screen.getByRole("link", { name: "Eventos" }).getAttribute("aria-current")).toBe("page");
    expect(suenaCard.textContent).not.toMatch(/12000|cupo|libre|reservado|disponible/i);

    const img = screen.getByAltText("La ciudad suena");
    fireEvent.error(img);
    expect(screen.queryByAltText("La ciudad suena")).toBeNull();
  });

  it("filters, validates date ranges, handles pagination and recovers from errors", async () => {
    let firstAttempt = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (firstAttempt) {
        firstAttempt = false;
        return { ok: false, status: 503, json: async () => ({}) };
      }
      if (url.includes("ciudad=Mendoza")) {
        return { ok: true, json: async () => ({ eventos: [], pagina: 1, total_paginas: 0 }) };
      }
      if (url.includes("pagina=2")) {
        return { ok: true, json: async () => ({ ...CATALOG_RESPONSE, pagina: 2, total_paginas: 2 }) };
      }
      return { ok: true, json: async () => CATALOG_RESPONSE };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "La ciudad suena" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Siguiente →" }));
    expect(await screen.findByText(/Página 2 de 2/)).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/eventos/catalogo?pagina=2",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    await user.type(screen.getByLabelText("Desde"), "2027-07-10");
    await user.type(screen.getByLabelText("Hasta"), "2027-07-01");
    await user.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(screen.getByRole("alert").textContent).toContain("posterior");

    await user.clear(screen.getByLabelText("Hasta"));
    await user.type(screen.getByLabelText("Hasta"), "2028-07-11");
    await user.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(screen.getByRole("alert").textContent).toContain("365 días");
    const callsBefore365 = fetchMock.mock.calls.length;

    await user.clear(screen.getByLabelText("Desde"));
    await user.type(screen.getByLabelText("Desde"), "2027-01-01");
    await user.clear(screen.getByLabelText("Hasta"));
    await user.type(screen.getByLabelText("Hasta"), "2028-01-01");
    await user.type(screen.getByLabelText("Ciudad"), "Mendoza");
    await user.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(await screen.findByText(/No encontramos eventos/)).toBeTruthy();
    expect(fetchMock.mock.calls.length).toBe(callsBefore365 + 1);
  });

  it("opens #eventos/:id with live availability and seat states, and redirects login back without auto-purchase", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/eventos/catalogo")) {
        return { ok: true, json: async () => CATALOG_RESPONSE };
      }
      if (url === "/eventos/ev-1") {
        return { ok: true, json: async () => DETAIL_RESPONSE };
      }
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 17 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 1 }) };
      }
      if (url === "/auth/me") {
        return {
          ok: true,
          json: async () => ({
            account_id: "c1",
            email: "cliente@example.com",
            roles: [{ role: "cliente", status: "activo" }],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.signIn.mockResolvedValue({
      access_token: "token-c1",
      csrf_token: "csrf-1",
      expires_in: 600,
      generation: "g1",
    });

    const user = userEvent.setup();
    render(<App />);

    const card = (await screen.findByText("La ciudad suena")).closest("a")!;
    await user.click(card);

    expect(await screen.findByText("Disponibles ahora (General): 17")).toBeTruthy();
    expect(screen.getByText(/17 disponibles/)).toBeTruthy();

    await user.click(screen.getByLabelText(/Platea/));
    expect(screen.getByText("Disponibles ahora (Platea): 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Asiento A2 reservado" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Asiento A3 vendido" })).toHaveProperty("disabled", true);

    await user.click(screen.getByRole("button", { name: "Asiento A1 libre" }));
    expect(screen.getByText(/Seleccionado: Platea A · A1/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Ingresar para continuar" }));
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();

    await user.type(screen.getByLabelText("Email"), "cliente@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "password123");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByRole("button", { name: "Continuar con la compra" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Cliente · Cuenta/ })).toBeTruthy();

    const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(calledUrls.some((u) => u.includes("/compras") || u.includes("/reservas"))).toBe(false);
  });

  it("redirects protected routes to login and returns to the original route after authentication", async () => {
    window.location.hash = "#organizador";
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
      if (url === "/eventos") {
        return { ok: true, json: async () => [] };
      }
      return { ok: true, json: async () => CATALOG_RESPONSE };
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.signIn.mockResolvedValue({
      access_token: "token-org",
      csrf_token: "csrf-org",
      expires_in: 600,
      generation: "g2",
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(window.location.hash).toBe("#acceso");

    await user.type(screen.getByLabelText("Email"), "org@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "password123");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByRole("heading", { name: "Mis eventos" })).toBeTruthy();
    expect(window.location.hash).toBe("#organizador");
  });

  it("refreshes numbered seat states when live availability differs and marks inactive events", async () => {
    window.location.hash = "#eventos/ev-1";
    let detailCall = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/eventos/ev-1") {
        detailCall += 1;
        if (detailCall === 1) return { ok: true, json: async () => DETAIL_RESPONSE };
        return {
          ok: true,
          json: async () => ({
            ...DETAIL_RESPONSE,
            activo: false,
            modalidades: [
              DETAIL_RESPONSE.modalidades[0],
              {
                ...DETAIL_RESPONSE.modalidades[1],
                sectores: [
                  {
                    ...DETAIL_RESPONSE.modalidades[1].sectores[0],
                    asientos: [
                      { id: "s-1", fila: "A", numero: 1, estado: "libre" },
                      { id: "s-2", fila: "A", numero: 2, estado: "libre" },
                      { id: "s-3", fila: "A", numero: 3, estado: "vendido" },
                    ],
                  },
                ],
              },
            ],
          }),
        };
      }
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 17 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 2 }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByText(/dado de baja/)).toBeTruthy();
    await user.click(screen.getByLabelText(/Platea/));
    expect(screen.getByRole("button", { name: "Asiento A2 libre" })).toHaveProperty("disabled", true);
    expect(detailCall).toBe(2);
  });

  it("loads authenticated role links into Navbar even when landing on public #catalogo", async () => {
    mocks.restore.mockResolvedValueOnce({
      access_token: "token-cliente",
      csrf_token: "csrf-1",
      expires_in: 600,
      generation: "g3",
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") {
        return {
          ok: true,
          json: async () => ({
            account_id: "c1",
            email: "cliente@example.com",
            roles: [{ role: "cliente", status: "activo" }],
          }),
        };
      }
      return { ok: true, json: async () => CATALOG_RESPONSE };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByRole("heading", { name: "La ciudad suena" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: /Cliente · Cuenta/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Recomendados" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mis entradas" })).toBeTruthy();
  });

  it("refreshes numbered seat map even when total disponibles count stays unchanged", async () => {
    window.location.hash = "#eventos/ev-1";
    let detailCall = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/eventos/ev-1") {
        detailCall += 1;
        if (detailCall === 1) return { ok: true, json: async () => DETAIL_RESPONSE };
        return {
          ok: true,
          json: async () => ({
            ...DETAIL_RESPONSE,
            modalidades: [
              DETAIL_RESPONSE.modalidades[0],
              {
                ...DETAIL_RESPONSE.modalidades[1],
                sectores: [
                  {
                    ...DETAIL_RESPONSE.modalidades[1].sectores[0],
                    asientos: [
                      { id: "s-1", fila: "A", numero: 1, estado: "vendido" },
                      { id: "s-2", fila: "A", numero: 2, estado: "libre" },
                      { id: "s-3", fila: "A", numero: 3, estado: "vendido" },
                    ],
                  },
                ],
              },
            ],
          }),
        };
      }
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 17 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 1 }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByText("Disponibles ahora (General): 17")).toBeTruthy();
    await user.click(screen.getByLabelText(/Platea/));
    expect(screen.getByRole("button", { name: "Asiento A1 vendido" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Asiento A2 libre" })).toHaveProperty("disabled", false);
    expect(detailCall).toBe(2);
  });

  it("replaces protected history entry on redirect to #acceso so Back returns cleanly and login keeps destination", async () => {
    window.history.replaceState(null, "", "/#catalogo");
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") {
        return {
          ok: true,
          json: async () => ({
            account_id: "c1",
            email: "cliente@example.com",
            roles: [{ role: "cliente", status: "activo" }],
          }),
        };
      }
      return { ok: true, json: async () => CATALOG_RESPONSE };
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.signIn.mockResolvedValue({
      access_token: "token-c1",
      csrf_token: "csrf-1",
      expires_in: 600,
      generation: "g4",
    });

    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "La ciudad suena" })).toBeTruthy();

    const replaceSpy = vi.spyOn(window.history, "replaceState");
    const historyLengthBefore = window.history.length;

    window.history.pushState(null, "", "/#cuenta");
    window.dispatchEvent(new HashChangeEvent("hashchange"));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(window.location.hash).toBe("#acceso");
    expect(replaceSpy).toHaveBeenCalledWith(null, "", "/#acceso");
    expect(window.history.length).toBe(historyLengthBefore + 1);

    // Simula pulsar Atrás desde #acceso: vuelve a #catalogo sin quedar atrapado en #cuenta
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await screen.findByRole("heading", { name: "La ciudad suena" })).toBeTruthy();
    expect(window.location.hash).toBe("#catalogo");

    // Reintenta ir a #cuenta sin sesión y luego inicia sesión: debe respetar el destino guardado
    window.history.pushState(null, "", "/#cuenta");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();

    await user.type(screen.getByLabelText("Email"), "cliente@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "password123");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByText("cliente@example.com")).toBeTruthy();
    expect(window.location.hash).toBe("#cuenta");
    replaceSpy.mockRestore();
  });

  it("validates numbered seat selection and advances to #compra only with active cliente role", async () => {
    window.location.hash = "#eventos/ev-1";
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") {
        return {
          ok: true,
          json: async () => ({
            account_id: "c1",
            email: "cliente@example.com",
            roles: [{ role: "cliente", status: "activo" }],
          }),
        };
      }
      if (url === "/eventos/ev-1") {
        return { ok: true, json: async () => DETAIL_RESPONSE };
      }
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 17 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 1 }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.restore.mockResolvedValue({
      access_token: "token-c1",
      csrf_token: "csrf-1",
      expires_in: 600,
      generation: "g-c1",
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByLabelText(/Platea/));
    await user.click(screen.getByRole("button", { name: "Continuar con la compra" }));
    expect(await screen.findByRole("alert")).toMatchObject({
      textContent: "Elegí un asiento para continuar.",
    });
    expect(window.location.hash).toBe("#eventos/ev-1");

    await user.click(screen.getByRole("button", { name: "Asiento A1 libre" }));
    await user.click(screen.getByRole("button", { name: "Continuar con la compra" }));

    expect(await screen.findByRole("heading", { name: "Revisá tu entrada" })).toBeTruthy();
    expect(window.location.hash).toBe("#compra");
    expect(screen.getByText(/Platea A · Asiento A1/)).toBeTruthy();
  });

  it("blocks purchase continuation on #eventos/:id when account lacks active cliente role", async () => {
    window.location.hash = "#eventos/ev-1";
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
      if (url === "/eventos/ev-1") {
        return { ok: true, json: async () => DETAIL_RESPONSE };
      }
      if (url === "/eventos/ev-1/modalidades/m-gen/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 17 }) };
      }
      if (url === "/eventos/ev-1/modalidades/m-num/disponibilidad") {
        return { ok: true, json: async () => ({ disponibles: 1 }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.restore.mockResolvedValue({
      access_token: "token-org",
      csrf_token: "csrf-org",
      expires_in: 600,
      generation: "g-org",
    });

    render(<App />);

    expect(await screen.findByText(/Necesitás el rol de cliente activo para comprar entradas/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continuar con la compra" })).toBeNull();
  });
});
