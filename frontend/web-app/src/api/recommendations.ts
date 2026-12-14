export type ModalidadTipo = "general" | "numerado";

export type Preferencias = {
  texto: string | null;
  lugar: string | null;
  fecha_desde: string | null;
  fecha_hasta: string | null;
  tipo_modalidad: ModalidadTipo | null;
  actualizado_en: string | null;
};

export type PreferenciasIn = {
  texto: string | null;
  lugar: string | null;
  fecha_desde: string | null;
  fecha_hasta: string | null;
  tipo_modalidad: ModalidadTipo | null;
};

export type RecomendacionCriterio = "preferencias" | "historial" | "proximos";

export type RecomendacionEvento = {
  id: string;
  nombre: string;
  descripcion: string | null;
  fecha: string;
  ciudad: string | null;
  provincia: string | null;
  venue: string;
  imagen_url: string | null;
  modalidades: Array<{ id: string; nombre: string; tipo: string }>;
  score: number;
};

export type RecomendacionesOut = {
  criterio: RecomendacionCriterio;
  eventos: RecomendacionEvento[];
};

export class RecommendationsError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail?: string,
  ) {
    super(detail || "Recommendations request failed");
  }
}

async function readJson<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    let detail: string | undefined;
    try {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      detail = undefined;
    }
    throw new RecommendationsError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export async function getPreferencias(
  token: string,
  signal?: AbortSignal,
): Promise<Preferencias> {
  return readJson<Preferencias>("/compras/preferencias", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export async function savePreferencias(
  token: string,
  payload: PreferenciasIn,
  signal?: AbortSignal,
): Promise<Preferencias> {
  return readJson<Preferencias>("/compras/preferencias", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function deletePreferencias(
  token: string,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/compras/preferencias", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) {
    throw new RecommendationsError(response.status);
  }
}

export async function getRecomendaciones(
  token: string,
  signal?: AbortSignal,
): Promise<RecomendacionesOut> {
  return readJson<RecomendacionesOut>("/compras/recomendaciones", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}
