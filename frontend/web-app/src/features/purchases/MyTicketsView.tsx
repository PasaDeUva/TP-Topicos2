import { useEffect, useState } from "react";
import { ComprasError, listCompras, type CompraOut } from "../../api/compras";
import { getEventoDetalle, type EventoDetalle } from "../../api/events";
import { formatEventDate, formatLocation } from "../catalog/format";
import { resolveTicketLabel } from "./ConfirmationView";

type Props = {
  token: string;
  onInvalidSession: () => void;
  onSelectCompra: (compra: CompraOut, evento: EventoDetalle | null) => void;
  onExploreCatalog: () => void;
  onGoToPreferences: () => void;
};

function formatDateBadge(iso: string): { day: string; month: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { day: "--", month: "---" };
  }
  const day = String(date.getDate()).padStart(2, "0");
  const month = date
    .toLocaleDateString("es-AR", { month: "short" })
    .replace(".", "")
    .toUpperCase();
  return { day, month };
}

export default function MyTicketsView({
  token,
  onInvalidSession,
  onSelectCompra,
  onExploreCatalog,
  onGoToPreferences,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    compras: CompraOut[];
    eventsMap: Record<string, EventoDetalle | null>;
  } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  const requestKey = `${token}:${refreshTick}`;
  const current = snapshot?.key === requestKey ? snapshot : null;
  const error = failure?.key === requestKey ? failure.message : "";
  const loading = !current && !error;

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      const compras = await listCompras(token, controller.signal);
      if (controller.signal.aborted) return;

      const uniqueEventIds = Array.from(new Set(compras.map((item) => item.evento_id)));
      const eventEntries = await Promise.all(
        uniqueEventIds.map(async (eventoId) => {
          try {
            const detail = await getEventoDetalle(eventoId, controller.signal);
            return [eventoId, detail] as const;
          } catch {
            return [eventoId, null] as const;
          }
        }),
      );
      if (controller.signal.aborted) return;

      setSnapshot({
        key: requestKey,
        compras,
        eventsMap: Object.fromEntries(eventEntries),
      });
      setFailure((prev) => (prev?.key === requestKey ? null : prev));
    }

    load().catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      if (cause instanceof ComprasError) {
        if (cause.status === 401) {
          onInvalidSession();
          return;
        }
        if (cause.status === 403) {
          setFailure({
            key: requestKey,
            message: "Necesitás el rol de cliente activo para consultar tus entradas.",
          });
          return;
        }
      }
      setFailure({
        key: requestKey,
        message: "No se pudieron cargar tus entradas. Intentá nuevamente.",
      });
    });

    return () => controller.abort();
  }, [onInvalidSession, requestKey, token]);

  return (
    <section className="tickets-screen" aria-label="Mis entradas">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Tu próxima salida</p>
          <h1>Mis entradas</h1>
          <p className="lead">Tus compras, en un solo lugar.</p>
        </div>
        <div className="inline-links">
          <a
            className="button-link"
            href="#preferencias"
            onClick={() => onGoToPreferences()}
          >
            Preferencias y recomendados ↗
          </a>
          <a
            className="button-link"
            href="#catalogo"
            onClick={() => onExploreCatalog()}
          >
            Explorar eventos ↗
          </a>
        </div>
      </div>

      {loading && (
        <div className="panel">
          <p className="state" role="status">
            Cargando tus entradas...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="panel notice-panel">
          <p className="notice notice-error" role="alert">
            {error}
          </p>
          <div className="role-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => setRefreshTick((curr) => curr + 1)}
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {!loading && !error && current && current.compras.length === 0 && (
        <div className="panel notice-panel">
          <p className="state">Todavía no tenés entradas confirmadas.</p>
          <div className="role-actions">
            <a
              className="button button-primary"
              href="#catalogo"
              onClick={() => onExploreCatalog()}
            >
              Explorar eventos
            </a>
          </div>
        </div>
      )}

      {!loading && !error && current && current.compras.length > 0 && (
        <div className="purchase-list">
          {current.compras.map((compra) => {
            const evento = current.eventsMap[compra.evento_id] ?? null;
            const badge = formatDateBadge(evento ? evento.fecha : compra.creado_en);
            const ticketLabel = resolveTicketLabel(compra, evento);
            const statusLabel = compra.estado === "confirmada" ? "Confirmada" : compra.estado;
            const confirmHash = `#confirmacion/${encodeURIComponent(compra.id)}`;

            return (
              <article key={compra.id} className="purchase-card">
                <div className="purchase-date" aria-hidden="true">
                  <strong>{badge.day}</strong>
                  <span>{badge.month}</span>
                </div>
                <div className="purchase-body">
                  <span className="badge">{statusLabel}</span>
                  <h3>{evento ? evento.nombre : `Evento ${compra.evento_id.slice(0, 8)}`}</h3>
                  {evento && (
                    <p>
                      {formatEventDate(evento.fecha)} ·{" "}
                      {formatLocation(evento.ciudad, evento.provincia)} · {evento.venue}
                    </p>
                  )}
                  <p>{ticketLabel}</p>
                  <p className="purchase-meta">
                    Compra #{compra.id} · Reserva #{compra.reserva_id} ·{" "}
                    {formatEventDate(compra.creado_en)}
                  </p>
                </div>
                <a
                  className="button-link"
                  href={confirmHash}
                  onClick={() => onSelectCompra(compra, evento)}
                >
                  Ver detalle ↗
                </a>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
