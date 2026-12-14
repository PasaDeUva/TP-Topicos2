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
import PreferencesView from "../src/features/recommendations/PreferencesView";

const CLIENT_ACCOUNT = {
  account_id: "cli-1",
  email: "cliente@example.com",
  roles: [{ role: "cliente", status: "activo" }],
};

const EMPTY_PREFS = {
  texto: null,
  lugar: null,
  fecha_desde: null,
  fecha_hasta: null,
  tipo_modalidad: null,
  actualizado_en: null,
};

const RECS_HISTORIAL = {
  criterio: "historial",
  eventos: [
    {
      id: "ev-1",
      nombre: "La ciudad suena",
      descripcion: null,
      fecha: "2027-06-12T20:00:00-03:00",
      ciudad: "Córdoba",
      provincia: "Córdoba",
      venue: "Centro Cultural del Puerto",
      imagen_url: null,
      modalidades: [{ id: "m-1", nombre: "General", tipo: "general" }],
      score: 1,
    },
  ],
};

beforeEach(() => {
  window.location.hash = "#preferencias";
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

describe("preferences and recommendations (#preferencias)", () => {
  it("loads preferences and recommendations, saves edits, and resets to history", async () => {
    let savedBody: string | undefined;
    let deleted = false;
    let recCalls = 0;

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/compras/preferencias" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => EMPTY_PREFS };
      }
      if (url === "/compras/preferencias" && init?.method === "PUT") {
        savedBody = String(init.body);
        return {
          ok: true,
          json: async () => ({
            ...JSON.parse(savedBody),
            actualizado_en: "2026-12-13T12:00:00Z",
          }),
        };
      }
      if (url === "/compras/preferencias" && init?.method === "DELETE") {
        deleted = true;
        return { ok: true, status: 204 };
      }
      if (url === "/compras/recomendaciones") {
        recCalls += 1;
        if (recCalls === 2) {
          return {
            ok: true,
            json: async () => ({ ...RECS_HISTORIAL, criterio: "preferencias" }),
          };
        }
        return { ok: true, json: async () => RECS_HISTORIAL };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText("Criterio: Basado en tu historial")).toBeTruthy();
    expect(screen.getByText("La ciudad suena")).toBeTruthy();

    await user.type(screen.getByLabelText("Texto o interés"), "música");
    await user.type(screen.getByLabelText("Lugar o ciudad"), "Córdoba");
    await user.selectOptions(screen.getByLabelText("Tipo de modalidad"), "general");
    await user.click(screen.getByRole("button", { name: "Guardar preferencias" }));

    expect(
      await screen.findByText("Preferencias guardadas. Recomendaciones actualizadas."),
    ).toBeTruthy();
    expect(screen.getByText("Criterio: Ordenado según tus preferencias")).toBeTruthy();
    expect(JSON.parse(savedBody!)).toEqual({
      texto: "música",
      lugar: "Córdoba",
      fecha_desde: null,
      fecha_hasta: null,
      tipo_modalidad: "general",
    });

    await user.click(screen.getByRole("button", { name: "Restablecer (usar historial)" }));
    expect(
      await screen.findByText("Preferencias eliminadas. Se restableció el criterio predeterminado."),
    ).toBeTruthy();
    expect(deleted).toBe(true);
    expect(screen.getByText("Criterio: Basado en tu historial")).toBeTruthy();
  });

  it("shows empty state when no events are available and rejects inverted date ranges", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/compras/preferencias") return { ok: true, json: async () => EMPTY_PREFS };
      if (url === "/compras/recomendaciones") {
        return { ok: true, json: async () => ({ criterio: "proximos", eventos: [] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByText("No hay próximos eventos disponibles para recomendar en este momento."),
    ).toBeTruthy();

    await user.type(screen.getByLabelText("Fecha desde"), "2027-05-10");
    await user.type(screen.getByLabelText("Fecha hasta"), "2027-05-01");
    await user.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    expect((await screen.findByRole("alert")).textContent).toContain("fecha hasta");
  });

  it("invalidates session on 401 and blocks accounts without active cliente role", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/auth/me") return { ok: true, json: async () => CLIENT_ACCOUNT };
      if (url === "/compras/preferencias") return { ok: false, status: 401, json: async () => ({}) };
      if (url === "/compras/recomendaciones") {
        return { ok: false, status: 401, json: async () => ({}) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(window.location.hash).toBe("#acceso");
  });

  it("aborts in-flight submit/reset and unlocks buttons when token rotates", async () => {
    let resolveSave!: (value: unknown) => void;
    let saveSignal: AbortSignal | undefined;
    let rejectDelete!: (reason?: unknown) => void;
    let deleteSignal: AbortSignal | undefined;

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/compras/preferencias" && (!init?.method || init.method === "GET")) {
        return { ok: true, json: async () => EMPTY_PREFS };
      }
      if (url === "/compras/recomendaciones") {
        return { ok: true, json: async () => RECS_HISTORIAL };
      }
      if (url === "/compras/preferencias" && init?.method === "PUT") {
        saveSignal = init.signal ?? undefined;
        return new Promise((resolve) => {
          resolveSave = resolve;
        });
      }
      if (url === "/compras/preferencias" && init?.method === "DELETE") {
        deleteSignal = init.signal ?? undefined;
        return new Promise((_, reject) => {
          rejectDelete = reject;
        });
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const onInvalidSession = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <PreferencesView
        token="token-1"
        onInvalidSession={onInvalidSession}
        onSelectEvento={vi.fn()}
        onExploreCatalog={vi.fn()}
      />,
    );

    expect(await screen.findByText("Criterio: Basado en tu historial")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    expect(saveSignal?.aborted).toBe(false);
    expect(
      (screen.getByRole("button", { name: "Guardando..." }) as HTMLButtonElement).disabled,
    ).toBe(true);

    rerender(
      <PreferencesView
        token="token-2"
        onInvalidSession={onInvalidSession}
        onSelectEvento={vi.fn()}
        onExploreCatalog={vi.fn()}
      />,
    );

    expect(saveSignal?.aborted).toBe(true);
    resolveSave({ ok: true, json: async () => EMPTY_PREFS });

    expect(
      await screen.findByRole("button", { name: "Guardar preferencias" }),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Guardar preferencias" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    expect(
      screen.queryByText("Preferencias guardadas. Recomendaciones actualizadas."),
    ).toBeNull();

    await user.click(screen.getByRole("button", { name: "Restablecer (usar historial)" }));
    expect(deleteSignal?.aborted).toBe(false);

    rerender(
      <PreferencesView
        token="token-3"
        onInvalidSession={onInvalidSession}
        onSelectEvento={vi.fn()}
        onExploreCatalog={vi.fn()}
      />,
    );

    expect(deleteSignal?.aborted).toBe(true);
    rejectDelete(new Error("aborted"));

    expect(
      (
        (await screen.findByRole("button", {
          name: "Restablecer (usar historial)",
        })) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(onInvalidSession).not.toHaveBeenCalled();
    expect(
      screen.queryByText("No se pudieron eliminar las preferencias. Intentá nuevamente."),
    ).toBeNull();
  });
});
