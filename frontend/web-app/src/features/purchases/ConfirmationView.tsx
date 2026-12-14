import { useEffect, useState } from "react";
import { ComprasError, getCompra, type CompraOut } from "../../api/compras";
import { getEventoDetalle, type EventoDetalle } from "../../api/events";
import { formatEventDate, formatLocation } from "../catalog/format";
import { formatTicketSummary } from "./types";

type Props = {
  token: string;
  compraId: string;
  initialCompra?: CompraOut | null;
  initialEvento?: EventoDetalle | null;
  onInvalidSession: () => void;
  onGoToTickets: () => void;
  onExploreCatalog: () => void;
};

export function resolveTicketLabel(compra: CompraOut, evento: EventoDetalle | null): string {
  if (!evento) {
    return compra.asiento_id ? "Entrada numerada · 1 asiento" : "Entrada confirmada · 1 entrada";
  }
  const modalidad = evento.modalidades.find((mod) => mod.id === compra.modalidad_id);
  if (!modalidad) {
    return "Entrada confirmada · 1 entrada";
  }
  if (compra.asiento_id && modalidad.tipo === "numerado") {
    for (const sector of modalidad.sectores) {
      const seat = sector.asientos.find((item) => item.id === compra.asiento_id);
      if (seat) {
        return formatTicketSummary(modalidad.nombre, sector.nombre, `${seat.fila}${seat.numero}`);
      }
    }
    return formatTicketSummary(modalidad.nombre, null, "asignado");
  }
  return formatTicketSummary(modalidad.nombre);
}

export default function ConfirmationView({
  token,
  compraId,
  initialCompra = null,
  initialEvento = null,
  onInvalidSession,
  onGoToTickets,
  onExploreCatalog,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    compra: CompraOut;
    evento: EventoDetalle | null;
  } | null>(() =>
    initialCompra && initialCompra.id === compraId
      ? {
          key: `${compraId}:0`,
          compra: initialCompra,
          evento: initialEvento?.id === initialCompra.evento_id ? initialEvento : null,
        }
      : null,
  );
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
    notFound?: boolean;
  } | null>(null);

  const requestKey = `${compraId}:${refreshTick}`;
  const current = snapshot?.key === requestKey ? snapshot : null;
  const error = failure?.key === requestKey ? failure : null;
  const loading = !current && !error;

  useEffect(() => {
    const controller = new AbortController();
    const hasInitialCompra = initialCompra && initialCompra.id === compraId;
    const hasInitialEvento =
      hasInitialCompra && initialEvento && initialEvento.id === initialCompra.evento_id;

    if (hasInitialCompra && hasInitialEvento && refreshTick === 0) {
      return () => controller.abort();
    }

    async function load() {
      const compra = hasInitialCompra
        ? initialCompra
        : await getCompra(token, compraId, controller.signal);
      if (controller.signal.aborted) return;

      let evento: EventoDetalle | null =
        initialEvento && initialEvento.id === compra.evento_id ? initialEvento : null;
      if (!evento) {
        try {
          evento = await getEventoDetalle(compra.evento_id, controller.signal);
        } catch {
          evento = null;
        }
      }
      if (controller.signal.aborted) return;

      setSnapshot({ key: requestKey, compra, evento });
      setFailure((prev) => (prev?.key === requestKey ? null : prev));
    }

    load().catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      if (cause instanceof ComprasError) {
        if (cause.status === 401) {
          onInvalidSession();
          return;
        }
        if (cause.status === 404) {
          setFailure({
            key: requestKey,
            message: "No encontramos el comprobante solicitado o no pertenece a tu cuenta.",
            notFound: true,
          });
          return;
        }
      }
      setFailure({
        key: requestKey,
        message: "No se pudo consultar el comprobante. Intentá nuevamente.",
      });
    });

    return () => controller.abort();
  }, [compraId, initialCompra, initialEvento, onInvalidSession, refreshTick, requestKey, token]);

  if (loading) {
    return (
      <section className="panel" aria-label="Comprobante de compra">
        <p className="state" role="status">
          Cargando comprobante de compra...
        </p>
      </section>
    );
  }

  if (error || !current) {
    return (
      <section className="panel notice-panel" aria-label="Comprobante de compra">
        <p className="notice notice-error" role="alert">
          {error?.message || "No se pudo cargar el comprobante."}
        </p>
        <div className="role-actions">
          {!error?.notFound && (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setRefreshTick((curr) => curr + 1)}
            >
              Reintentar
            </button>
          )}
          <a
            className="button button-secondary"
            href="#entradas"
            onClick={() => onGoToTickets()}
          >
            Ir a mis entradas
          </a>
          <a
            className="button button-secondary"
            href="#catalogo"
            onClick={() => onExploreCatalog()}
          >
            Explorar catálogo
          </a>
        </div>
      </section>
    );
  }

  const { compra, evento } = current;
  const ticketLabel = resolveTicketLabel(compra, evento);
  const eventTitle = evento ? evento.nombre : `Evento ${compra.evento_id.slice(0, 8)}`;
  const eventDate = evento ? formatEventDate(evento.fecha) : formatEventDate(compra.creado_en);
  const statusLabel = compra.estado === "confirmada" ? "Confirmada" : compra.estado;

  return (
    <section className="confirmation-screen" aria-label="Confirmación de compra">
      <div className="success-icon" aria-hidden="true">
        ✓
      </div>
      <p className="eyebrow">Compra confirmada</p>
      <h1>¡Nos vemos ahí!</h1>
      <p className="lead">Tu entrada está confirmada. Podés consultarla en Mis entradas.</p>

      <div className="ticket">
        <div>
          <small>{eventTitle.toUpperCase()}</small>
          <h3>
            {eventDate} · {statusLabel}
          </h3>
          <p>{ticketLabel}</p>
          {evento && (
            <p className="ticket-place">
              {formatLocation(evento.ciudad, evento.provincia)} · {evento.venue}
            </p>
          )}
          <p className="ticket-meta">
            Compra #{compra.id} · Reserva #{compra.reserva_id}
          </p>
        </div>
        <div className="ticket-edge" aria-hidden="true">
          T
        </div>
      </div>

      <div className="role-actions">
        <a
          className="button button-primary"
          href="#entradas"
          onClick={() => onGoToTickets()}
        >
          Ver mis entradas
        </a>
        <a
          className="button button-secondary"
          href="#catalogo"
          onClick={() => onExploreCatalog()}
        >
          Explorar eventos
        </a>
      </div>
    </section>
  );
}
