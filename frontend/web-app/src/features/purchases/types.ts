import type { EventoDetalle, ModalidadDetalle } from "../../api/events";

export type PendingPurchase = {
  evento: EventoDetalle;
  modalidad: ModalidadDetalle;
  sectorNombre: string | null;
  asientoId: string | null;
  asientoLabel: string | null;
  precio: string | null;
  idempotencyKey: string;
};

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatTicketSummary(
  modalidadNombre: string,
  sectorNombre?: string | null,
  asientoLabel?: string | null,
): string {
  if (asientoLabel) {
    const area = sectorNombre || modalidadNombre;
    return `${area} · Asiento ${asientoLabel}`;
  }
  return `${modalidadNombre} · 1 entrada`;
}
