import { useEffect, useState } from "react";
import { deleteEvento, EventsError, getEventos, type EventoDetalle } from "../../api/events";
import { formatEventDate } from "../catalog/format";

type Props = {
  token: string;
  accountId: string;
  flashMessage?: string;
  onClearFlash?: () => void;
  onInvalidSession: () => void;
  onCreate: () => void;
  onEdit: (eventoId: string) => void;
};

function formatOrganizerLocation(evento: EventoDetalle): string {
  if (!evento.ciudad && !evento.provincia) {
    return `Sin ubicación estructurada · ${evento.venue}`;
  }
  const area = [evento.ciudad, evento.provincia].filter(Boolean).join(", ");
  return `${area} · ${evento.venue}`;
}

export default function OrganizerEventsView({
  token,
  accountId,
  flashMessage,
  onClearFlash,
  onInvalidSession,
  onCreate,
  onEdit,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [snapshot, setSnapshot] = useState<{ key: string; items: EventoDetalle[] } | null>(null);
  const [loadFailure, setLoadFailure] = useState<{ key: string; message: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const requestKey = `${token}:${accountId}:${refreshTick}`;
  const items = snapshot?.key === requestKey ? snapshot.items : null;
  const loadError = loadFailure?.key === requestKey ? loadFailure.message : "";
  const loading = items === null && !loadError;

  useEffect(() => {
    const controller = new AbortController();
    getEventos(controller.signal)
      .then((allEvents) => {
        if (controller.signal.aborted) return;
        const ownEvents = allEvents
          .filter((ev) => ev.owner_id === accountId)
          .sort((a, b) => Number(b.activo) - Number(a.activo) || b.creado_en.localeCompare(a.creado_en));
        setSnapshot({ key: requestKey, items: ownEvents });
        setLoadFailure((curr) => (curr?.key === requestKey ? null : curr));
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof EventsError && cause.status === 401) {
          onInvalidSession();
          return;
        }
        setSnapshot((curr) => (curr?.key === requestKey ? null : curr));
        setLoadFailure({
          key: requestKey,
          message: "No se pudieron cargar tus eventos. Intentá nuevamente.",
        });
      });
    return () => controller.abort();
  }, [accountId, onInvalidSession, requestKey]);

  async function confirmDeactivate(eventoId: string) {
    setBusyDeleteId(eventoId);
    setActionError("");
    setActionMessage("");
    onClearFlash?.();
    try {
      const updated = await deleteEvento(token, eventoId);
      setSnapshot((curr) =>
        curr?.key === requestKey
          ? {
              ...curr,
              items: curr.items.map((item) => (item.id === updated.id ? updated : item)),
            }
          : curr,
      );
      setConfirmDeleteId(null);
      setActionMessage(`El evento "${updated.nombre}" pasó a estado Inactivo.`);
    } catch (cause: unknown) {
      if (cause instanceof EventsError && cause.status === 401) {
        onInvalidSession();
        return;
      }
      if (cause instanceof EventsError && cause.status === 403) {
        setActionError("No tenés permisos de organizador habilitado para dar de baja este evento.");
      } else if (cause instanceof EventsError && cause.status === 404) {
        setActionError("El evento ya no existe o no pertenece a tu cuenta.");
      } else {
        setActionError("No se pudo dar de baja el evento. Intentá nuevamente.");
      }
    } finally {
      setBusyDeleteId((curr) => (curr === eventoId ? null : curr));
    }
  }

  const noticeText = actionMessage || flashMessage || "";

  return (
    <section className="organizer-screen" id="organizador" aria-label="Mis eventos">
      <div className="organizer-header">
        <div>
          <p className="eyebrow">Espacio de organización</p>
          <h1>Mis eventos</h1>
          <p className="lead">Creá, editá y gestioná tus próximos encuentros.</p>
        </div>
        <a
          className="button button-primary organizer-new-btn"
          href="#editar"
          onClick={(event) => {
            event.preventDefault();
            onClearFlash?.();
            onCreate();
          }}
        >
          Crear evento +
        </a>
      </div>

      <p className="notice organizer-notice">
        Para crear, editar o dar de baja eventos, el rol de organizador debe estar habilitado.
      </p>

      {noticeText && (
        <p className="notice notice-success" role="status">
          {noticeText}
        </p>
      )}
      {actionError && (
        <p className="notice notice-error" role="alert">
          {actionError}
        </p>
      )}

      {loading && (
        <p className="state" role="status">
          Cargando tus eventos...
        </p>
      )}

      {loadError && (
        <div className="notice notice-error" role="alert">
          <p>{loadError}</p>
          <button
            className="button-link"
            type="button"
            onClick={() => setRefreshTick((curr) => curr + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {!loading && !loadError && items && items.length === 0 && (
        <div className="panel">
          <p className="empty-state">Todavía no creaste eventos propios.</p>
          <div className="role-actions">
            <a
              className="button button-primary organizer-new-btn"
              href="#editar"
              onClick={(event) => {
                event.preventDefault();
                onClearFlash?.();
                onCreate();
              }}
            >
              Crear mi primer evento
            </a>
          </div>
        </div>
      )}

      {!loading && !loadError && items && items.length > 0 && (
        <div className="panel table-wrap">
          <table className="organizer-table">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {items.map((evento) => {
                const isConfirming = confirmDeleteId === evento.id;
                const isBusy = busyDeleteId === evento.id;
                return (
                  <tr key={evento.id}>
                    <td>
                      <strong>{evento.nombre}</strong>
                      <small className="table-sub">{formatOrganizerLocation(evento)}</small>
                    </td>
                    <td>{formatEventDate(evento.fecha)}</td>
                    <td>
                      <span className={evento.activo ? "badge" : "badge badge-inactive"}>
                        {evento.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <a
                          className="button-link"
                          href={`#editar/${encodeURIComponent(evento.id)}`}
                          onClick={(event) => {
                            event.preventDefault();
                            onClearFlash?.();
                            onEdit(evento.id);
                          }}
                        >
                          Editar ↗
                        </a>
                        {evento.activo &&
                          (!isConfirming ? (
                            <button
                              type="button"
                              className="button-link button-danger-link"
                              disabled={busyDeleteId !== null}
                              onClick={() => {
                                setActionError("");
                                setActionMessage("");
                                setConfirmDeleteId(evento.id);
                              }}
                            >
                              Dar de baja
                            </button>
                          ) : (
                            <span className="inline-confirm" role="group" aria-label={`Confirmar baja de ${evento.nombre}`}>
                              <button
                                type="button"
                                className="button button-secondary button-compact"
                                disabled={isBusy}
                                onClick={() => void confirmDeactivate(evento.id)}
                              >
                                {isBusy ? "Procesando..." : "Confirmar baja"}
                              </button>
                              <button
                                type="button"
                                className="button-link"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancelar
                              </button>
                            </span>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
