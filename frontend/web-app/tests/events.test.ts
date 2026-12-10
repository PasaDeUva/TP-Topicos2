import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EventsError,
  getCatalogo,
  getEventoDetalle,
  getModalidadDisponibilidad,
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
});
