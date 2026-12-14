import { afterEach, describe, expect, it, vi } from "vitest";
import { ComprasError, createCompra, getCompra, listCompras } from "../src/api/compras";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("compras api client", () => {
  it("creates a general purchase sending Authorization and Idempotency-Key without asiento_id", async () => {
    const compra = {
      id: "cmp-1",
      cliente_id: "cli-1",
      evento_id: "ev-1",
      modalidad_id: "mod-1",
      reserva_id: "res-1",
      asiento_id: null,
      estado: "confirmada",
      creado_en: "2026-06-12T20:00:00Z",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => compra,
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createCompra(
      "tok-123",
      { evento_id: "ev-1", modalidad_id: "mod-1", asiento_id: null },
      "idem-1",
    );

    expect(result).toEqual(compra);
    expect(fetchMock).toHaveBeenCalledWith("/compras", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer tok-123",
        "Idempotency-Key": "idem-1",
      },
      body: JSON.stringify({ evento_id: "ev-1", modalidad_id: "mod-1" }),
      signal: undefined,
    });
  });

  it("creates a numbered purchase including asiento_id", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "cmp-2", asiento_id: "seat-1" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await createCompra(
      "tok-123",
      { evento_id: "ev-1", modalidad_id: "mod-2", asiento_id: "seat-1" },
      "idem-2",
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/compras",
      expect.objectContaining({
        body: JSON.stringify({
          evento_id: "ev-1",
          modalidad_id: "mod-2",
          asiento_id: "seat-1",
        }),
      }),
    );
  });

  it("lists purchases and fetches a single purchase with encoded id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: "cmp-1" }],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "cmp/1" }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const list = await listCompras("tok-abc");
    const detail = await getCompra("tok-abc", "cmp/1");

    expect(list).toEqual([{ id: "cmp-1" }]);
    expect(detail).toEqual({ id: "cmp/1" });
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/compras", {
      headers: { Authorization: "Bearer tok-abc" },
      signal: undefined,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/compras/cmp%2F1", {
      headers: { Authorization: "Bearer tok-abc" },
      signal: undefined,
    });
  });

  it("maps 401, 403, 404, 409 and 503 responses to ComprasError with detail", async () => {
    for (const status of [401, 403, 404, 409, 503]) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status,
          json: async () => ({ detail: `err-${status}` }),
        }),
      );

      await expect(listCompras("tok")).rejects.toMatchObject({
        status,
        detail: `err-${status}`,
      } satisfies Partial<ComprasError>);
    }
  });
});
