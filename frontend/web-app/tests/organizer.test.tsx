import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import {
  buildEventoPayload,
  draftFromEventoDetalle,
  findInheritedDuplicateSectorModalities,
  hasDuplicateSectorNames,
  localDatetimeToIsoWithOffset,
  parseSeatsExpression,
  toLocalDatetimeInput,
  type DraftEvento,
} from "../src/features/organizer/eventForm";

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

const ORG_ACCOUNT = {
  account_id: "org-1",
  email: "org@example.com",
  roles: [{ role: "organizador", status: "habilitado" }],
};

const OWN_ACTIVE_EVENT = {
  id: "ev-own-1",
  owner_id: "org-1",
  nombre: "Rock en el Kempes",
  descripcion: "Festival al aire libre",
  venue: "Estadio Kempes",
  ciudad: "Córdoba",
  provincia: "Córdoba",
  imagen_url: null,
  fecha: "2027-06-12T23:00:00Z",
  activo: true,
  creado_en: "2027-01-01T00:00:00Z",
  modalidades: [
    { id: "m-1", nombre: "General", tipo: "general", precio: "15000.00", cupo: 200, sectores: [] },
    {
      id: "m-2",
      nombre: "Platea",
      tipo: "numerado",
      precio: null,
      cupo: null,
      sectores: [
        {
          id: "sec-1",
          nombre: "Platea Baja",
          precio: "25000.00",
          asientos: [
            { id: "a-1", fila: "A", numero: 1, estado: "libre" },
            { id: "a-2", fila: "A", numero: 2, estado: "vendido" },
          ],
        },
      ],
    },
  ],
};

const OWN_HISTORIC_INACTIVE = {
  id: "ev-hist-1",
  owner_id: "org-1",
  nombre: "Acústico Histórico",
  descripcion: null,
  venue: "Teatro Centro",
  ciudad: null,
  provincia: null,
  imagen_url: null,
  fecha: "2026-11-10T21:00:00Z",
  activo: false,
  creado_en: "2026-10-01T00:00:00Z",
  modalidades: [
    { id: "m-h1", nombre: "Entrada Única", tipo: "general", precio: "8000.00", cupo: 50, sectores: [] },
  ],
};

const OTHER_OWNER_EVENT = {
  ...OWN_ACTIVE_EVENT,
  id: "ev-other-1",
  owner_id: "org-999",
  nombre: "Evento Ajeno",
};

beforeEach(() => {
  window.location.hash = "";
  mocks.restore.mockResolvedValue({
    access_token: "tok-org",
    csrf_token: "csrf-1",
    expires_in: 600,
    generation: "g1",
  });
  mocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  window.location.hash = "";
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("organizer eventForm helpers", () => {
  it("converts datetime-local values to ISO with offset and parses seats cleanly", () => {
    const iso = localDatetimeToIsoWithOffset("2027-06-12T20:00");
    expect(iso).toMatch(/^2027-06-12T20:00:00[+-]\d{2}:\d{2}$/);
    expect(toLocalDatetimeInput(iso!)).toBe("2027-06-12T20:00");
    expect(localDatetimeToIsoWithOffset("invalid")).toBeNull();

    const parsed = parseSeatsExpression("A", "1, 2, 4-6");
    expect(parsed).toEqual({
      ok: true,
      asientos: [
        { fila: "A", numero: 1 },
        { fila: "A", numero: 2 },
        { fila: "A", numero: 4 },
        { fila: "A", numero: 5 },
        { fila: "A", numero: 6 },
      ],
    });
    expect(parseSeatsExpression("", "1").ok).toBe(false);
    expect(parseSeatsExpression("A", "5-2").ok).toBe(false);
    expect(parseSeatsExpression("A", "1, 1").ok).toBe(false);
    expect(parseSeatsExpression("A", "abc").ok).toBe(false);
  });

  it("detects duplicate sector names and enforces location and payload rules", () => {
    expect(hasDuplicateSectorNames([{ nombre: "Platea" }, { nombre: " platea " }])).toBe(true);
    expect(hasDuplicateSectorNames([{ nombre: "Platea A" }, { nombre: "Platea B" }])).toBe(false);

    const draft: DraftEvento = {
      nombre: "Show",
      venue: "Teatro",
      ciudad: "",
      provincia: "",
      fecha: "2027-06-12T20:00",
      imagen_url: "ftp://invalid.com/img.png",
      descripcion: "",
      modalidades: [
        {
          key: "m1",
          id: "mod-1",
          tipo: "numerado",
          nombre: "Platea",
          precio: "",
          cupo: "",
          sectores: [
            { key: "s1", nombre: "Platea", precio: "100", fila: "A", asientosRaw: "1", lockedSeats: [{ fila: "A", numero: 1 }] },
            { key: "s2", nombre: "platea", precio: "200", fila: "B", asientosRaw: "1", lockedSeats: [{ fila: "B", numero: 1 }] },
          ],
        },
      ],
    };

    expect(findInheritedDuplicateSectorModalities(draft)).toEqual(["Platea"]);
    expect(buildEventoPayload(draft, false, false).ok).toBe(false);

    draft.ciudad = "Córdoba";
    draft.provincia = "Córdoba";
    expect(buildEventoPayload(draft, false, false).ok).toBe(false); // ftp imagen_url
    draft.imagen_url = "";
    const dupErr = buildEventoPayload(draft, true, true);
    expect(dupErr.ok).toBe(false);

    // Historical event without location can keep both null on edit, but not only one
    const historicDraft: DraftEvento = {
      nombre: "Histórico",
      venue: "Teatro",
      ciudad: "",
      provincia: "",
      fecha: "2027-06-12T20:00",
      imagen_url: "",
      descripcion: "",
      modalidades: [
        { key: "m1", id: "mod-g", tipo: "general", nombre: "General", precio: "5000", cupo: "30", sectores: [] },
      ],
    };
    expect(buildEventoPayload(historicDraft, true, false)).toMatchObject({
      ok: true,
      payload: { ciudad: null, provincia: null },
    });
    expect(buildEventoPayload(historicDraft, true, true).ok).toBe(false);
    historicDraft.ciudad = "Rosario";
    expect(buildEventoPayload(historicDraft, true, false).ok).toBe(false);

    // Preserves exact original sector name (e.g. trailing space) on existing numbered modalities,
    // while still normalizing duplicates and trimming newly created sectors.
    const loadedDraft = draftFromEventoDetalle({
      ...OWN_ACTIVE_EVENT,
      modalidades: [
        {
          id: "m-space",
          nombre: "Platea",
          tipo: "numerado",
          precio: null,
          cupo: null,
          sectores: [
            {
              id: "s-space",
              nombre: "Platea ",
              precio: "25000.00",
              asientos: [{ id: "a-1", fila: "A", numero: 1, estado: "libre" }],
            },
          ],
        },
      ],
    });
    loadedDraft.modalidades[0].sectores[0].precio = "29500.00";
    const builtExisting = buildEventoPayload(loadedDraft, true, true);
    expect(builtExisting).toMatchObject({
      ok: true,
      payload: {
        modalidades: [
          {
            id: "m-space",
            sectores: [{ nombre: "Platea ", precio: "29500.00" }],
          },
        ],
      },
    });

    const newModDraft: DraftEvento = {
      ...loadedDraft,
      modalidades: [
        {
          key: "m-new",
          tipo: "numerado",
          nombre: "VIP",
          precio: "",
          cupo: "",
          sectores: [
            { key: "s-new", nombre: " VIP ", precio: "35000", fila: "B", asientosRaw: "1" },
          ],
        },
      ],
    };
    expect(buildEventoPayload(newModDraft, false, false)).toMatchObject({
      ok: true,
      payload: {
        modalidades: [{ sectores: [{ nombre: "VIP", precio: "35000" }] }],
      },
    });

    loadedDraft.modalidades[0].sectores.push({
      key: "s-space-dup",
      nombre: "platea",
      precio: "30000.00",
      fila: "B",
      asientosRaw: "1",
      lockedSeats: [{ fila: "B", numero: 1 }],
    });
    expect(buildEventoPayload(loadedDraft, true, true).ok).toBe(false);
  });
});

describe("role guards and permissions error handling (#organizador, #editar, #admin)", () => {
  it("shows the administration screen instead of account details for an active admin", async () => {
    window.location.hash = "#admin";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => ({ account_id: "admin-1", email: "admin@example.com", roles: [{ role: "administrador", status: "activo" }] }) };
      return { ok: true, json: async () => [] };
    }));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Administración" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Administrar organizadores" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Roles de la cuenta" })).toBeNull();
  });

  it("distinguishes permission check loading from 503 failure with Retry in #editar and #admin without rendering forms", async () => {
    window.location.hash = "#editar";
    let authCalls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") {
        authCalls += 1;
        if (authCalls === 1) return { ok: false, status: 503, json: async () => ({}) };
        return { ok: true, json: async () => ORG_ACCOUNT };
      }
      return { ok: true, json: async () => [] };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudieron verificar los permisos");
    expect(screen.queryByRole("heading", { name: "Crear evento" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Crear evento" })).toBeTruthy();

    // Now check #admin with failing /auth/me -> shows retry error and hides OrganizerAdmin
    cleanup();
    authCalls = 0;
    window.location.hash = "#admin";
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudieron verificar los permisos");
    expect(screen.queryByRole("heading", { name: "Administrar organizadores" })).toBeNull();
  });

  it("blocks #organizador/#editar for pending/client accounts and #admin for non-admin accounts", async () => {
    window.location.hash = "#organizador";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") {
          return {
            ok: true,
            json: async () => ({
              account_id: "u-1",
              email: "pend@example.com",
              roles: [{ role: "organizador", status: "pendiente" }],
            }),
          };
        }
        return { ok: true, json: async () => [] };
      }),
    );

    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("pendiente de habilitación");
    expect(screen.queryByRole("heading", { name: "Mis eventos" })).toBeNull();

    cleanup();
    window.location.hash = "#admin";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") {
          return {
            ok: true,
            json: async () => ORG_ACCOUNT,
          };
        }
        return { ok: true, json: async () => [] };
      }),
    );

    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("administrador activo");
    expect(screen.queryByRole("heading", { name: "Administrar organizadores" })).toBeNull();
  });

  it("redirects #editar/:id without session via replaceState and returns after login", async () => {
    mocks.restore.mockRejectedValueOnce({ status: 401 });
    window.history.replaceState(null, "", "/#catalogo");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
        if (url === "/eventos/ev-own-1") return { ok: true, json: async () => OWN_ACTIVE_EVENT };
        return { ok: true, json: async () => ({ eventos: [], pagina: 1, total_paginas: 0 }) };
      }),
    );
    mocks.signIn.mockResolvedValue({
      access_token: "tok-org",
      csrf_token: "csrf-1",
      expires_in: 600,
      generation: "g2",
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/No encontramos eventos|Cargando/);

    window.history.pushState(null, "", "/#editar/ev-own-1");
    window.dispatchEvent(new HashChangeEvent("hashchange"));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(window.location.hash).toBe("#acceso");

    await user.type(screen.getByLabelText("Email"), "org@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "password123");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByRole("heading", { name: "Editar evento" })).toBeTruthy();
    expect(window.location.hash).toBe("#editar/ev-own-1");
  });
});

describe("OrganizerEventsView (#organizador) and EventEditorView (#editar)", () => {
  it("filters own events, handles empty state, inline cancel/confirm delete without Reactivar", async () => {
    window.location.hash = "#organizador";
    let listAttempt = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
      if (url === "/eventos" && (!init?.method || init.method === "GET")) {
        listAttempt += 1;
        if (listAttempt === 1) return { ok: false, status: 503, json: async () => ({}) };
        return { ok: true, json: async () => [OWN_ACTIVE_EVENT, OWN_HISTORIC_INACTIVE, OTHER_OWNER_EVENT] };
      }
      if (url === "/eventos/ev-own-1" && init?.method === "DELETE") {
        return { ok: true, json: async () => ({ ...OWN_ACTIVE_EVENT, activo: false }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await screen.findByRole("button", { name: "Reintentar" });
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Rock en el Kempes")).toBeTruthy();
    expect(screen.getByText("Acústico Histórico")).toBeTruthy();
    expect(screen.getByText(/Sin ubicación estructurada/)).toBeTruthy();
    expect(screen.queryByText("Evento Ajeno")).toBeNull();

    // Cancel inline confirm does not call DELETE
    await user.click(screen.getByRole("button", { name: "Dar de baja" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "DELETE")).toBe(false);

    // Confirm inline delete executes DELETE and removes Reactivar
    await user.click(screen.getByRole("button", { name: "Dar de baja" }));
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(await screen.findByText(/pasó a estado Inactivo/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reactivar/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Dar de baja" })).toBeNull();

    // Empty state for organizer with zero own events
    cleanup();
    window.location.hash = "#organizador";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
        if (url === "/eventos") return { ok: true, json: async () => [OTHER_OWNER_EVENT] };
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
    render(<App />);
    expect(await screen.findByText(/Todavía no creaste eventos propios/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crear mi primer evento" })).toBeTruthy();
  });

  it("creates mixed general+numerado event and rejects duplicate sector names before calling API", async () => {
    window.location.hash = "#editar";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
      if (url === "/eventos" && init?.method === "POST") {
        return { ok: true, json: async () => OWN_ACTIVE_EVENT };
      }
      if (url === "/eventos") return { ok: true, json: async () => [OWN_ACTIVE_EVENT] };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Crear evento" })).toBeTruthy();

    await user.type(screen.getByLabelText("Nombre"), "Festival Primavera");
    await user.type(screen.getByLabelText("Lugar"), "Anfiteatro");
    await user.type(screen.getByLabelText(/Ciudad/), "Córdoba");
    await user.type(screen.getByLabelText(/Provincia/), "Córdoba");
    await user.type(screen.getByLabelText("Fecha y hora"), "2027-09-21T20:30");

    // Add a numbered modality and a duplicate-named sector first
    await user.click(screen.getByRole("button", { name: "+ Agregar numerada" }));
    await user.click(screen.getByRole("button", { name: "+ Agregar sector" }));
    await user.click(screen.getByRole("button", { name: /Guardar evento/ }));

    expect((await screen.findByRole("alert")).textContent).toContain("repetir el nombre de sector");
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toBe(false);

    // Fix second sector name to unique and submit
    const sectorInputs = screen.getAllByLabelText("Sector");
    await user.clear(sectorInputs[1]);
    await user.type(sectorInputs[1], "Platea Alta");
    await user.click(screen.getByRole("button", { name: /Guardar evento/ }));

    expect(await screen.findByRole("heading", { name: "Mis eventos" })).toBeTruthy();
    expect(screen.getByText("Evento creado correctamente.")).toBeTruthy();
    const postCall = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "POST");
    expect(postCall).toBeTruthy();
    const sentBody = JSON.parse(String((postCall![1] as RequestInit).body));
    expect(sentBody.fecha).toMatch(/^2027-09-21T20:30:00[+-]\d{2}:\d{2}$/);
    expect(sentBody.modalidades).toHaveLength(2);
    expect(sentBody.modalidades[1].sectores).toHaveLength(2);
  });

  it("handles edit preload, 409 conflict without losing draft, foreign event guard, and inherited duplicate sectors blocker", async () => {
    window.location.hash = "#editar/ev-own-1";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
      if (url === "/eventos/ev-own-1" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => OWN_ACTIVE_EVENT };
      }
      if (url === "/eventos/ev-own-1" && init?.method === "PUT") {
        return {
          ok: false,
          status: 409,
          json: async () => ({ detail: "no se puede eliminar modalidad con historial de reservas" }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    const nameInput = (await screen.findByLabelText("Nombre")) as HTMLInputElement;
    expect(nameInput.value).toBe("Rock en el Kempes");

    await user.clear(nameInput);
    await user.type(nameInput, "Rock Kempes Editado");
    await user.click(screen.getAllByRole("button", { name: "Quitar modalidad" })[0]);
    await user.click(screen.getByRole("button", { name: /Guardar evento/ }));

    expect((await screen.findByRole("alert")).textContent).toContain("historial de reservas");
    expect(((screen.getByLabelText("Nombre")) as HTMLInputElement).value).toBe("Rock Kempes Editado");

    // Inherited duplicate sector names inside existing numbered modality -> blocks save immediately
    cleanup();
    window.location.hash = "#editar/ev-dup";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
        if (url === "/eventos/ev-dup") {
          return {
            ok: true,
            json: async () => ({
              ...OWN_ACTIVE_EVENT,
              id: "ev-dup",
              modalidades: [
                {
                  id: "m-dup",
                  nombre: "Platea",
                  tipo: "numerado",
                  precio: null,
                  cupo: null,
                  sectores: [
                    { id: "s1", nombre: "Platea", precio: "100", asientos: [{ id: "a1", fila: "A", numero: 1, estado: "libre" }] },
                    { id: "s2", nombre: "Platea", precio: "200", asientos: [{ id: "a2", fila: "B", numero: 1, estado: "libre" }] },
                  ],
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("sectores con nombres repetidos");
    expect((screen.getByRole("button", { name: /Guardar evento/ }) as HTMLButtonElement).disabled).toBe(true);

    // Foreign event -> blocks form completely
    cleanup();
    window.location.hash = "#editar/ev-other-1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
        if (url === "/eventos/ev-other-1") return { ok: true, json: async () => OTHER_OWNER_EVENT };
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("no pertenece a tu cuenta");
    expect(screen.queryByRole("button", { name: /Guardar evento/ })).toBeNull();

    // Successful PUT edit of existing event preserving numbered modality id & updating sector price
    cleanup();
    window.location.hash = "#editar/ev-own-1";
    const okPutFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
      if (url === "/eventos/ev-own-1" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => OWN_ACTIVE_EVENT };
      }
      if (url === "/eventos/ev-own-1" && init?.method === "PUT") {
        return { ok: true, json: async () => ({ ...OWN_ACTIVE_EVENT, nombre: "Kempes Renovado" }) };
      }
      if (url === "/eventos") {
        return { ok: true, json: async () => [{ ...OWN_ACTIVE_EVENT, nombre: "Kempes Renovado" }] };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", okPutFetch);
    const editUser = userEvent.setup();
    render(<App />);
    const editName = (await screen.findByLabelText("Nombre")) as HTMLInputElement;
    await editUser.clear(editName);
    await editUser.type(editName, "Kempes Renovado");
    const sectorPrice = screen.getByLabelText("Precio del sector") as HTMLInputElement;
    await editUser.clear(sectorPrice);
    await editUser.type(sectorPrice, "31000.00");
    await editUser.click(screen.getByRole("button", { name: /Guardar evento/ }));

    expect(await screen.findByRole("heading", { name: "Mis eventos" })).toBeTruthy();
    expect(screen.getByText("Evento actualizado correctamente.")).toBeTruthy();
    const putCall = okPutFetch.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PUT");
    const putBody = JSON.parse(String((putCall![1] as RequestInit).body));
    expect(putBody.modalidades[1].id).toBe("m-2");
    expect(putBody.modalidades[1].sectores[0].precio).toBe("31000.00");

    // 401 on DELETE redirects/invalidates session back to #acceso
    cleanup();
    window.location.hash = "#organizador";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
        if (url === "/eventos" && (!init?.method || init.method === "GET")) {
          return { ok: true, json: async () => [OWN_ACTIVE_EVENT] };
        }
        if (url === "/eventos/ev-own-1" && init?.method === "DELETE") {
          return { ok: false, status: 401, json: async () => ({ detail: "invalid credentials" }) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
    const revUser = userEvent.setup();
    render(<App />);
    await revUser.click(await screen.findByRole("button", { name: "Dar de baja" }));
    await revUser.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(await screen.findByText("La sesión no es válida. Inicie sesión nuevamente.")).toBeTruthy();
    expect(window.location.hash).toBe("#acceso");
  });

  it("preserves trailing space in existing unique sector name on #editar/:id so PUT persists new price", async () => {
    window.location.hash = "#editar/ev-space";
    let storedEvent = {
      ...OWN_ACTIVE_EVENT,
      id: "ev-space",
      nombre: "Show Sector Espacio",
      modalidades: [
        {
          id: "m-space",
          nombre: "Platea",
          tipo: "numerado",
          precio: null,
          cupo: null,
          sectores: [
            {
              id: "s-space",
              nombre: "Platea ",
              precio: "25000.00",
              asientos: [{ id: "a-1", fila: "A", numero: 1, estado: "libre" }],
            },
          ],
        },
      ],
    };

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => ORG_ACCOUNT };
      if (url === "/eventos/ev-space" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => storedEvent };
      }
      if (url === "/eventos/ev-space" && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        const sentSectors: Array<{ nombre: string; precio: string }> =
          body.modalidades[0]?.sectores ?? [];
        const sectorByExactName = new Map(sentSectors.map((s) => [s.nombre, s]));
        storedEvent = {
          ...storedEvent,
          modalidades: storedEvent.modalidades.map((m) => ({
            ...m,
            sectores: m.sectores.map((sec) => ({
              ...sec,
              precio: sectorByExactName.get(sec.nombre)?.precio ?? sec.precio,
            })),
          })),
        };
        return { ok: true, json: async () => storedEvent };
      }
      if (url === "/eventos" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => [storedEvent] };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    const priceInput = (await screen.findByLabelText("Precio del sector")) as HTMLInputElement;
    expect(priceInput.value).toBe("25000.00");

    await user.clear(priceInput);
    await user.type(priceInput, "29500.00");
    await user.click(screen.getByRole("button", { name: /Guardar evento/ }));

    expect(await screen.findByRole("heading", { name: "Mis eventos" })).toBeTruthy();
    expect(screen.getByText("Evento actualizado correctamente.")).toBeTruthy();

    const putCall = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PUT");
    const putBody = JSON.parse(String((putCall![1] as RequestInit).body));
    expect(putBody.modalidades[0].sectores[0].nombre).toBe("Platea ");
    expect(putBody.modalidades[0].sectores[0].precio).toBe("29500.00");

    await user.click(screen.getByRole("link", { name: /Editar/ }));
    const reloadedPrice = (await screen.findByLabelText("Precio del sector")) as HTMLInputElement;
    expect(reloadedPrice.value).toBe("29500.00");
  });
});
