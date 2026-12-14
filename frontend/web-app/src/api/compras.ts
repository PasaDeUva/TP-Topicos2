export type CompraIn = {
  cliente_id?: string | null;
  evento_id: string;
  modalidad_id: string;
  asiento_id?: string | null;
};

export type CompraOut = {
  id: string;
  cliente_id: string;
  evento_id: string;
  modalidad_id: string;
  reserva_id: string;
  asiento_id: string | null;
  estado: string;
  creado_en: string;
};

export class ComprasError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail?: string,
  ) {
    super(detail || "Compras request failed");
  }
}

function comprasUrl(path: string): string {
  const configured = import.meta.env.VITE_COMPRAS_ORIGIN;
  if (!configured) return path;
  const url = new URL(configured);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid Compras origin");
  }
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Compras origin requires HTTPS outside local development");
  }
  return `${url.origin}${path}`;
}

async function readComprasJson<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(comprasUrl(path), init);
  if (!response.ok) {
    let detail: string | undefined;
    try {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      detail = undefined;
    }
    throw new ComprasError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export async function createCompra(
  token: string,
  payload: CompraIn,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<CompraOut> {
  const body: Record<string, string> = {
    evento_id: payload.evento_id,
    modalidad_id: payload.modalidad_id,
  };
  if (payload.cliente_id) {
    body.cliente_id = payload.cliente_id;
  }
  if (payload.asiento_id) {
    body.asiento_id = payload.asiento_id;
  }

  return readComprasJson<CompraOut>("/compras", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal,
  });
}

export async function listCompras(token: string, signal?: AbortSignal): Promise<CompraOut[]> {
  return readComprasJson<CompraOut[]>("/compras", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export async function getCompra(
  token: string,
  compraId: string,
  signal?: AbortSignal,
): Promise<CompraOut> {
  return readComprasJson<CompraOut>(`/compras/${encodeURIComponent(compraId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}
