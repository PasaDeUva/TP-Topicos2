import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EventsError,
  createEvento,
  deleteEvento,
  getCatalogo,
  getEventoDetalle,
  getEventos,
  getModalidadDisponibilidad,
  updateEvento,
} from "../src/api/events";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("events api client", () => {
  it("queries /eventos/catalogo trimming optional filters", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ eventos: [], pagina: 2, total_paginas: 3 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const page = await getCatalogo({
      ciudad: "  Córdoba ",
      provincia: "  ",
      fecha_desde: "2027-06-01",
      fecha_hasta: "2027-06-30",
      pagina: 2,
      tamano: 10,
    });

    expect(page).toEqual({ eventos: [], pagina: 2, total_paginas: 3 });
    expect(fetchMock).toHaveBeenCalledWith(
      "/eventos/catalogo?ciudad=C%C3%B3rdoba&fecha_desde=2027-06-01&fecha_hasta=2027-06-30&pagina=2&tamano=10",
      { signal: undefined },
    );
  });

  it("queries event detail and live availability with encoded IDs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "ev-1", nombre: "Rock", modalidades: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ disponibles: 42 }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const detail = await getEventoDetalle("ev-1");
    const avail = await getModalidadDisponibilidad("ev-1", "mod-1");

    expect(detail.nombre).toBe("Rock");
    expect(avail).toEqual({ disponibles: 42 });
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/eventos/ev-1", { signal: undefined });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/eventos/ev-1/modalidades/mod-1/disponibilidad",
      { signal: undefined },
    );
  });

  it("validates VITE_EVENTS_ORIGIN and maps error status with detail", async () => {
    vi.stubEnv("VITE_EVENTS_ORIGIN", "http://events.example.com");
    await expect(getCatalogo()).rejects.toThrow("HTTPS");

    vi.stubEnv("VITE_EVENTS_ORIGIN", "https://events.example.com");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ detail: "invalid query parameter" }),
      }),
    );

    await expect(getCatalogo()).rejects.toMatchObject({
      name: "Error",
      status: 400,
      detail: "invalid query parameter",
    } satisfies Partial<EventsError>);
  });

  it("lists, creates, updates and deletes events sending Bearer token and propagating status codes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: "ev-1", owner_id: "org-1", nombre: "Show" }],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "ev-2", owner_id: "org-1", nombre: "Nuevo" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ detail: "no se puede eliminar modalidad con historial de reservas" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ detail: "invalid credentials" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ detail: "forbidden" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ detail: "not found" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ detail: "identity unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "ev-1", activo: false }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const list = await getEventos();
    expect(list).toHaveLength(1);
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/eventos", { signal: undefined });

    const payload = {
      nombre: "Nuevo",
      venue: "Teatro",
      ciudad: "Córdoba",
      provincia: "Córdoba",
      fecha: "2027-06-12T20:00:00-03:00",
      modalidades: [{ nombre: "General", tipo: "general" as const, precio: "1500", cupo: 20 }],
    };
    const created = await createEvento("tok-org", payload);
    expect(created.id).toBe("ev-2");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/eventos",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok-org",
        },
        body: JSON.stringify(payload),
      }),
    );

    await expect(updateEvento("tok-org", "ev/1", payload)).rejects.toMatchObject({
      status: 409,
      detail: "no se puede eliminar modalidad con historial de reservas",
    } satisfies Partial<EventsError>);
    expect(fetchMock.mock.calls[2][0]).toBe("/eventos/ev%2F1");

    for (const [status, detail] of [
      [401, "invalid credentials"],
      [403, "forbidden"],
      [404, "not found"],
      [503, "identity unavailable"],
    ] as const) {
      await expect(deleteEvento("tok-org", "ev-1")).rejects.toMatchObject({
        status,
        detail,
      } satisfies Partial<EventsError>);
    }

    const deleted = await deleteEvento("tok-org", "ev-1");
    expect(deleted.activo).toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith("/eventos/ev-1", {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-org" },
      signal: undefined,
    });
  });
});
