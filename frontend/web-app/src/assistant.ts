export type AssistantOption = { id: string; texto: string };

export type AssistantEvent = {
  id: string;
  nombre: string;
  descripcion?: string | null;
  fecha: string;
  ciudad?: string | null;
  provincia?: string | null;
  lugar?: string | null;
  imagen_url?: string | null;
  modalidades?: { id: string; nombre: string; tipo: string }[];
};

export type AssistantResponse = {
  estado:
    | "resultados"
    | "aclaracion"
    | "sin_resultados"
    | "cuota_agotada"
    | "limite_frecuencia"
    | "no_disponible";
  mensaje: string;
  opciones: AssistantOption[];
  eventos: AssistantEvent[];
  conversacion_id?: string;
  reinicia_en?: string;
};

export type AssistantRequest =
  | { mensaje: string }
  | { conversacion_id: string; mensaje: string }
  | { conversacion_id: string; opcion: string };

const states = new Set<AssistantResponse["estado"]>([
  "resultados",
  "aclaracion",
  "sin_resultados",
  "cuota_agotada",
  "limite_frecuencia",
  "no_disponible",
]);

function isAssistantResponse(value: unknown): value is AssistantResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AssistantResponse>;
  return (
    typeof candidate.estado === "string" &&
    states.has(candidate.estado as AssistantResponse["estado"]) &&
    typeof candidate.mensaje === "string" &&
    Array.isArray(candidate.opciones) &&
    Array.isArray(candidate.eventos)
  );
}

export class AssistantRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly response: AssistantResponse | null,
  ) {
    super("Assistant request failed");
  }
}

export async function sendAssistantMessage(
  payload: AssistantRequest,
  accessToken?: string,
  signal?: AbortSignal,
): Promise<AssistantResponse> {
  const headers: HeadersInit = { "Content-Type": "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch("/asistente/mensajes", {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  let body: AssistantResponse | null = null;
  try {
    const parsed: unknown = await response.json();
    body = isAssistantResponse(parsed) ? parsed : null;
  } catch {
    body = null;
  }

  if (!response.ok) throw new AssistantRequestError(response.status, body);
  if (!body) throw new AssistantRequestError(response.status, null);
  return body;
}
