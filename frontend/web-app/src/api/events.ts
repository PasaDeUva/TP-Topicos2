export type CatalogoModalidad = {
  id: string;
  nombre: string;
  tipo: "general" | "numerado" | string;
};

export type CatalogoEvento = {
  id: string;
  nombre: string;
  descripcion: string | null;
  fecha: string;
  ciudad: string | null;
  provincia: string | null;
  venue: string;
  imagen_url: string | null;
  modalidades: CatalogoModalidad[];
};

export type CatalogoPagina = {
  eventos: CatalogoEvento[];
  pagina: number;
  total_paginas: number;
};

export type Asiento = {
  id: string;
  fila: string;
  numero: number;
  estado: "libre" | "reservado" | "vendido" | string;
};

export type Sector = {
  id: string;
  nombre: string;
  precio: string;
  asientos: Asiento[];
};

export type ModalidadDetalle = {
  id: string;
  nombre: string;
  tipo: "general" | "numerado" | string;
  precio: string | null;
  cupo: number | null;
  sectores: Sector[];
};

export type EventoDetalle = {
  id: string;
  owner_id: string;
  nombre: string;
  descripcion: string | null;
  venue: string;
  ciudad: string | null;
  provincia: string | null;
  imagen_url: string | null;
  fecha: string;
  activo: boolean;
  creado_en: string;
  modalidades: ModalidadDetalle[];
};

export type Disponibilidad = {
  disponibles: number;
};

export type AsientoInput = {
  fila: string;
  numero: number;
};

export type SectorInput = {
  nombre: string;
  precio: string;
  asientos: AsientoInput[];
};

export type ModalidadInput = {
  id?: string;
  nombre: string;
  tipo: "general" | "numerado";
  precio?: string | null;
  cupo?: number | null;
  sectores?: SectorInput[];
};

export type EventoInput = {
  nombre: string;
  descripcion?: string | null;
  venue: string;
  ciudad: string;
  provincia: string;
  imagen_url?: string | null;
  fecha: string;
  modalidades: ModalidadInput[];
};

export type EventoUpdateInput = Omit<EventoInput, "ciudad" | "provincia"> & {
  ciudad?: string | null;
  provincia?: string | null;
};

export type CatalogoFilters = {
  ciudad?: string;
  provincia?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  pagina?: number;
  tamano?: number;
};

export class EventsError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail?: string,
  ) {
    super(detail || "Events request failed");
  }
}

function eventsUrl(path: string): string {
  const configured = import.meta.env.VITE_EVENTS_ORIGIN;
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
    throw new Error("Invalid Events origin");
  }
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Events origin requires HTTPS outside local development");
  }
  return `${url.origin}${path}`;
}

async function readEventsJson<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(eventsUrl(path), init);
  if (!response.ok) {
    let detail: string | undefined;
    try {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      detail = undefined;
    }
    throw new EventsError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

function authJsonInit(
  method: "POST" | "PUT",
  token: string,
  payload: unknown,
  signal?: AbortSignal,
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal,
  };
}

export async function getEventos(signal?: AbortSignal): Promise<EventoDetalle[]> {
  return readEventsJson<EventoDetalle[]>("/eventos", { signal });
}

export async function createEvento(
  token: string,
  payload: EventoInput,
  signal?: AbortSignal,
): Promise<EventoDetalle> {
  return readEventsJson<EventoDetalle>("/eventos", authJsonInit("POST", token, payload, signal));
}

export async function updateEvento(
  token: string,
  eventoId: string,
  payload: EventoUpdateInput,
  signal?: AbortSignal,
): Promise<EventoDetalle> {
  return readEventsJson<EventoDetalle>(
    `/eventos/${encodeURIComponent(eventoId)}`,
    authJsonInit("PUT", token, payload, signal),
  );
}

export async function deleteEvento(
  token: string,
  eventoId: string,
  signal?: AbortSignal,
): Promise<EventoDetalle> {
  return readEventsJson<EventoDetalle>(`/eventos/${encodeURIComponent(eventoId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export async function getCatalogo(
  filters: CatalogoFilters = {},
  signal?: AbortSignal,
): Promise<CatalogoPagina> {
  const params = new URLSearchParams();
  const ciudad = filters.ciudad?.trim();
  const provincia = filters.provincia?.trim();
  if (ciudad) params.set("ciudad", ciudad);
  if (provincia) params.set("provincia", provincia);
  if (filters.fecha_desde) params.set("fecha_desde", filters.fecha_desde);
  if (filters.fecha_hasta) params.set("fecha_hasta", filters.fecha_hasta);
  if (filters.pagina !== undefined) params.set("pagina", String(filters.pagina));
  if (filters.tamano !== undefined) params.set("tamano", String(filters.tamano));

  const query = params.toString();
  return readEventsJson<CatalogoPagina>(
    query ? `/eventos/catalogo?${query}` : "/eventos/catalogo",
    { signal },
  );
}

export async function getEventoDetalle(
  eventoId: string,
  signal?: AbortSignal,
): Promise<EventoDetalle> {
  return readEventsJson<EventoDetalle>(`/eventos/${encodeURIComponent(eventoId)}`, { signal });
}

export async function getModalidadDisponibilidad(
  eventoId: string,
  modalidadId: string,
  signal?: AbortSignal,
): Promise<Disponibilidad> {
  return readEventsJson<Disponibilidad>(
    `/eventos/${encodeURIComponent(eventoId)}/modalidades/${encodeURIComponent(modalidadId)}/disponibilidad`,
    { signal },
  );
}
