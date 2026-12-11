import type {
  AsientoInput,
  EventoDetalle,
  EventoInput,
  EventoUpdateInput,
  ModalidadInput,
  SectorInput,
} from "../../api/events";

export type DraftSector = {
  key: string;
  nombre: string;
  precio: string;
  fila: string;
  asientosRaw: string;
  lockedSeats?: AsientoInput[];
};

export type DraftModalidad = {
  key: string;
  id?: string;
  tipo: "general" | "numerado";
  nombre: string;
  precio: string;
  cupo: string;
  sectores: DraftSector[];
};

export type DraftEvento = {
  nombre: string;
  venue: string;
  ciudad: string;
  provincia: string;
  fecha: string;
  imagen_url: string;
  descripcion: string;
  modalidades: DraftModalidad[];
};

const MAX_SEATS_PER_RANGE = 500;
const DECIMAL_RE = /^\d+(\.\d{1,2})?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function nextKey(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeSectorName(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Devuelve `true` si la lista de sectores contiene al menos un nombre repetido
 * (normalizado sin espacios extremos ni diferencia de mayúsculas/minúsculas).
 */
export function hasDuplicateSectorNames(sectores: readonly { nombre: string }[]): boolean {
  const seen = new Set<string>();
  for (const sector of sectores) {
    const normalized = normalizeSectorName(sector.nombre);
    if (!normalized) continue;
    if (seen.has(normalized)) return true;
    seen.add(normalized);
  }
  return false;
}

/**
 * Devuelve las modalidades numeradas ya existentes (`id` presente) que heredaron
 * sectores con el mismo nombre y no pueden guardarse de forma segura vía `PUT /eventos/{id}`.
 */
export function findInheritedDuplicateSectorModalities(draft: DraftEvento): string[] {
  const affected: string[] = [];
  for (const mod of draft.modalidades) {
    if (mod.id && mod.tipo === "numerado" && hasDuplicateSectorNames(mod.sectores)) {
      affected.push(mod.nombre.trim() || "Numerada");
    }
  }
  return affected;
}

/**
 * Formatea una fecha ISO recibida desde Eventos a `YYYY-MM-DDTHH:mm`
 * en la zona horaria local del navegador para precargar `<input type="datetime-local">`.
 */
export function toLocalDatetimeInput(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}T${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

/**
 * Convierte `YYYY-MM-DDTHH:mm` de `<input type="datetime-local">` a ISO 8601
 * con offset timezone explícito (`±HH:MM`) exigido por `events-service`.
 */
export function localDatetimeToIsoWithOffset(localValue: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localValue.trim(),
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  const dt = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day ||
    dt.getHours() !== hour ||
    dt.getMinutes() !== minute
  ) {
    return null;
  }

  const offsetMinutes = -dt.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offHours = pad2(Math.floor(absOffset / 60));
  const offMins = pad2(absOffset % 60);

  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${sign}${offHours}:${offMins}`;
}

/**
 * Convierte fila y lista/rangos de números (`1, 2, 5-8`) en `AsientoInput[]`,
 * validando valores >= 1 y ausencia de duplicados antes de enviar.
 */
export function parseSeatsExpression(
  filaInput: string,
  rawSeats: string,
): { ok: true; asientos: AsientoInput[] } | { ok: false; error: string } {
  const fila = filaInput.trim();
  if (!fila || fila.length > 10) {
    return { ok: false, error: "La fila del sector debe tener entre 1 y 10 caracteres." };
  }

  const tokens = rawSeats
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { ok: false, error: "Ingresá al menos un número de asiento (ej: 1, 2, 3 o 1-5)." };
  }

  const seen = new Set<number>();
  const asientos: AsientoInput[] = [];

  for (const token of tokens) {
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < start) {
        return { ok: false, error: `Rango de asientos inválido: "${token}".` };
      }
      if (end - start + 1 > MAX_SEATS_PER_RANGE) {
        return {
          ok: false,
          error: `Cada rango admite como máximo ${MAX_SEATS_PER_RANGE} asientos.`,
        };
      }
      for (let num = start; num <= end; num += 1) {
        if (seen.has(num)) {
          return { ok: false, error: `Asiento duplicado en fila ${fila}: ${num}.` };
        }
        seen.add(num);
        asientos.push({ fila, numero: num });
      }
      continue;
    }

    if (!/^\d+$/.test(token)) {
      return {
        ok: false,
        error: `Formato de asiento inválido: "${token}". Usá enteros positivos o rangos (ej: 1, 2, 3 o 1-5).`,
      };
    }

    const num = Number(token);
    if (num < 1) {
      return { ok: false, error: `El número de asiento debe ser >= 1 ("${token}").` };
    }
    if (seen.has(num)) {
      return { ok: false, error: `Asiento duplicado en fila ${fila}: ${num}.` };
    }
    seen.add(num);
    asientos.push({ fila, numero: num });
  }

  return { ok: true, asientos };
}

export function formatSeatsSummary(asientos: readonly { fila: string; numero: number }[]): string {
  const byRow = new Map<string, number[]>();
  for (const asiento of asientos) {
    const nums = byRow.get(asiento.fila) ?? [];
    nums.push(asiento.numero);
    byRow.set(asiento.fila, nums);
  }
  return Array.from(byRow.entries())
    .map(([fila, nums]) => `Fila ${fila}: ${nums.slice().sort((a, b) => a - b).join(", ")}`)
    .join(" · ");
}

export function createEmptySector(): DraftSector {
  return {
    key: nextKey("sec"),
    nombre: "Platea",
    precio: "18000",
    fila: "A",
    asientosRaw: "1, 2, 3",
  };
}

export function createEmptyModalidad(tipo: "general" | "numerado" = "general"): DraftModalidad {
  return {
    key: nextKey("mod"),
    tipo,
    nombre: tipo === "general" ? "General" : "Platea",
    precio: tipo === "general" ? "12000" : "",
    cupo: tipo === "general" ? "100" : "",
    sectores: tipo === "numerado" ? [createEmptySector()] : [],
  };
}

export function createEmptyDraftEvento(): DraftEvento {
  return {
    nombre: "",
    venue: "",
    ciudad: "",
    provincia: "",
    fecha: "",
    imagen_url: "",
    descripcion: "",
    modalidades: [createEmptyModalidad("general")],
  };
}

export function draftFromEventoDetalle(detail: EventoDetalle): DraftEvento {
  return {
    nombre: detail.nombre,
    venue: detail.venue,
    ciudad: detail.ciudad ?? "",
    provincia: detail.provincia ?? "",
    fecha: toLocalDatetimeInput(detail.fecha),
    imagen_url: detail.imagen_url ?? "",
    descripcion: detail.descripcion ?? "",
    modalidades: detail.modalidades.map((mod) => ({
      key: nextKey("mod"),
      id: mod.id,
      tipo: mod.tipo === "numerado" ? "numerado" : "general",
      nombre: mod.nombre,
      precio: mod.precio ?? "",
      cupo: mod.cupo !== null ? String(mod.cupo) : "",
      sectores: mod.sectores.map((sec) => ({
        key: nextKey("sec"),
        nombre: sec.nombre,
        precio: sec.precio,
        fila: sec.asientos[0]?.fila ?? "A",
        asientosRaw: sec.asientos.map((a) => String(a.numero)).join(", "),
        lockedSeats: sec.asientos.map((a) => ({ fila: a.fila, numero: a.numero })),
      })),
    })),
  };
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function buildEventoPayload(
  draft: DraftEvento,
  isEdit: boolean,
  hadOriginalLocation: boolean,
): { ok: true; payload: EventoInput | EventoUpdateInput } | { ok: false; error: string } {
  const nombre = draft.nombre.trim();
  const venue = draft.venue.trim();
  const ciudad = draft.ciudad.trim();
  const provincia = draft.provincia.trim();
  const descripcion = draft.descripcion.trim();
  const imagenUrl = draft.imagen_url.trim();

  if (!nombre || nombre.length > 255) {
    return { ok: false, error: "Ingresá el nombre del evento (hasta 255 caracteres)." };
  }
  if (!venue || venue.length > 255) {
    return { ok: false, error: "Ingresá el lugar del evento (hasta 255 caracteres)." };
  }

  if (!isEdit) {
    if (!ciudad || ciudad.length > 120 || !provincia || provincia.length > 120) {
      return { ok: false, error: "Ciudad y provincia son obligatorias para eventos nuevos." };
    }
  } else {
    if ((ciudad === "") !== (provincia === "")) {
      return {
        ok: false,
        error: "Informá ciudad y provincia juntas, o dejalas ambas vacías si el evento previo no tiene ubicación.",
      };
    }
    if (!ciudad && !provincia && hadOriginalLocation) {
      return {
        ok: false,
        error: "Este evento ya tiene ubicación registrada; ciudad y provincia son obligatorias.",
      };
    }
    if (ciudad.length > 120 || provincia.length > 120) {
      return { ok: false, error: "Ciudad y provincia admiten hasta 120 caracteres." };
    }
  }

  const fechaIso = localDatetimeToIsoWithOffset(draft.fecha);
  if (!fechaIso) {
    return { ok: false, error: "Ingresá una fecha y hora válidas." };
  }

  if (imagenUrl && (imagenUrl.length > 500 || !isValidHttpUrl(imagenUrl))) {
    return {
      ok: false,
      error: "La imagen opcional debe ser una URL http/https válida de hasta 500 caracteres.",
    };
  }

  if (draft.modalidades.length === 0) {
    return { ok: false, error: "Agregá al menos una modalidad de entrada." };
  }

  const modalidadesPayload: ModalidadInput[] = [];
  for (const mod of draft.modalidades) {
    const modNombre = mod.nombre.trim();
    if (!modNombre || modNombre.length > 100) {
      return { ok: false, error: "Cada modalidad debe tener nombre (hasta 100 caracteres)." };
    }

    if (mod.tipo === "general") {
      const precio = mod.precio.trim();
      const cupoRaw = mod.cupo.trim();
      if (!DECIMAL_RE.test(precio)) {
        return { ok: false, error: `Indicá un precio válido (>= 0) para "${modNombre}".` };
      }
      if (!/^\d+$/.test(cupoRaw)) {
        return { ok: false, error: `Indicá un cupo entero (>= 0) para "${modNombre}".` };
      }
      modalidadesPayload.push({
        ...(mod.id ? { id: mod.id } : {}),
        nombre: modNombre,
        tipo: "general",
        precio,
        cupo: Number(cupoRaw),
      });
      continue;
    }

    if (mod.sectores.length === 0) {
      return { ok: false, error: `La modalidad numerada "${modNombre}" requiere al menos un sector.` };
    }

    const sectorNames = new Set<string>();
    const sectoresPayload: SectorInput[] = [];
    for (const sector of mod.sectores) {
      const sectorNombre = sector.nombre.trim();
      // Preserve exact sector names on existing modalities because PUT updates prices by exact name lookup.
      const sectorPayloadNombre = mod.id ? sector.nombre : sectorNombre;
      const sectorPrecio = sector.precio.trim();
      if (!sectorNombre || sectorPayloadNombre.length > 100) {
        return { ok: false, error: `Cada sector de "${modNombre}" debe tener nombre (hasta 100 caracteres).` };
      }
      const normName = normalizeSectorName(sectorNombre);
      if (sectorNames.has(normName)) {
        if (mod.id) {
          return {
            ok: false,
            error: `La modalidad existente "${modNombre}" tiene sectores repetidos ("${sectorNombre}"). No se puede guardar porque PUT actualiza precios por nombre de sector.`,
          };
        }
        return {
          ok: false,
          error: `No podés repetir el nombre de sector "${sectorNombre}" dentro de la modalidad "${modNombre}".`,
        };
      }
      sectorNames.add(normName);

      if (!DECIMAL_RE.test(sectorPrecio)) {
        return { ok: false, error: `Indicá un precio válido (>= 0) para el sector "${sectorNombre}".` };
      }

      if (mod.id && sector.lockedSeats && sector.lockedSeats.length > 0) {
        sectoresPayload.push({
          nombre: sectorPayloadNombre,
          precio: sectorPrecio,
          asientos: sector.lockedSeats,
        });
        continue;
      }

      const parsedSeats = parseSeatsExpression(sector.fila, sector.asientosRaw);
      if (!parsedSeats.ok) {
        return { ok: false, error: `Sector "${sectorNombre}": ${parsedSeats.error}` };
      }
      sectoresPayload.push({
        nombre: sectorPayloadNombre,
        precio: sectorPrecio,
        asientos: parsedSeats.asientos,
      });
    }

    modalidadesPayload.push({
      ...(mod.id ? { id: mod.id } : {}),
      nombre: modNombre,
      tipo: "numerado",
      sectores: sectoresPayload,
    });
  }

  const base = {
    nombre,
    descripcion: descripcion || null,
    venue,
    imagen_url: imagenUrl || null,
    fecha: fechaIso,
    modalidades: modalidadesPayload,
  };

  if (!isEdit) {
    return {
      ok: true,
      payload: {
        ...base,
        ciudad,
        provincia,
      } satisfies EventoInput,
    };
  }

  return {
    ok: true,
    payload: {
      ...base,
      ciudad: ciudad || null,
      provincia: provincia || null,
    } satisfies EventoUpdateInput,
  };
}
