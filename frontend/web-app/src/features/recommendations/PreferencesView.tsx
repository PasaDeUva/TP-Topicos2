import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  RecommendationsError,
  deletePreferencias,
  getPreferencias,
  getRecomendaciones,
  savePreferencias,
  type ModalidadTipo,
  type RecomendacionCriterio,
  type RecomendacionEvento,
} from "../../api/recommendations";
import { formatEventDate, formatLocation } from "../catalog/format";

type Props = {
  token: string;
  onInvalidSession: () => void;
  onSelectEvento: (eventoId: string) => void;
  onExploreCatalog: () => void;
};

const CRITERIO_LABELS: Record<RecomendacionCriterio, string> = {
  preferencias: "Criterio: Ordenado según tus preferencias",
  historial: "Criterio: Basado en tu historial",
  proximos: "Criterio: Próximos eventos disponibles",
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

export default function PreferencesView({
  token,
  onInvalidSession,
  onSelectEvento,
  onExploreCatalog,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [texto, setTexto] = useState("");
  const [lugar, setLugar] = useState("");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [tipoModalidad, setTipoModalidad] = useState<"" | ModalidadTipo>("");

  const [criterio, setCriterio] = useState<RecomendacionCriterio>("proximos");
  const [eventos, setEventos] = useState<RecomendacionEvento[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  const requestKey = `${token}:${refreshTick}`;
  const error = failure?.key === requestKey ? failure.message : "";
  const loading = loadedKey !== requestKey && !error;
  const busy = busyKey === requestKey;

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;

    Promise.all([
      getPreferencias(token, controller.signal),
      getRecomendaciones(token, controller.signal),
    ])
      .then(([prefs, recs]) => {
        if (controller.signal.aborted) return;
        setTexto(prefs.texto ?? "");
        setLugar(prefs.lugar ?? "");
        setFechaDesde(prefs.fecha_desde ?? "");
        setFechaHasta(prefs.fecha_hasta ?? "");
        setTipoModalidad(prefs.tipo_modalidad ?? "");
        setCriterio(recs.criterio);
        setEventos(recs.eventos);
        setLoadedKey(requestKey);
        setFailure((prev) => (prev?.key === requestKey ? null : prev));
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof RecommendationsError && cause.status === 401) {
          onInvalidSession();
          return;
        }
        setFailure({
          key: requestKey,
          message:
            "No se pudieron cargar tus preferencias y recomendaciones. Intentá nuevamente.",
        });
      });

    return () => {
      controller.abort();
      if (activeRequest.current === controller) {
        activeRequest.current = null;
      }
    };
  }, [onInvalidSession, requestKey, token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setStatusMessage("");

    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      setFormError("La fecha hasta no puede ser anterior a la fecha desde.");
      return;
    }

    const controller = activeRequest.current;
    if (!controller || controller.signal.aborted) return;
    const scopeKey = requestKey;

    setBusyKey(scopeKey);
    try {
      await savePreferencias(
        token,
        {
          texto: texto.trim() || null,
          lugar: lugar.trim() || null,
          fecha_desde: fechaDesde || null,
          fecha_hasta: fechaHasta || null,
          tipo_modalidad: tipoModalidad || null,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const recs = await getRecomendaciones(token, controller.signal);
      if (controller.signal.aborted) return;
      setCriterio(recs.criterio);
      setEventos(recs.eventos);
      setStatusMessage("Preferencias guardadas. Recomendaciones actualizadas.");
    } catch (cause: unknown) {
      if (controller.signal.aborted) return;
      if (cause instanceof RecommendationsError && cause.status === 401) {
        onInvalidSession();
        return;
      }
      setFormError("No se pudieron guardar las preferencias. Intentá nuevamente.");
    } finally {
      if (!controller.signal.aborted) {
        setBusyKey((curr) => (curr === scopeKey ? null : curr));
      }
    }
  }

  async function handleReset() {
    const controller = activeRequest.current;
    if (!controller || controller.signal.aborted) return;
    const scopeKey = requestKey;

    setFormError("");
    setStatusMessage("");
    setBusyKey(scopeKey);
    try {
      await deletePreferencias(token, controller.signal);
      if (controller.signal.aborted) return;
      setTexto("");
      setLugar("");
      setFechaDesde("");
      setFechaHasta("");
      setTipoModalidad("");
      const recs = await getRecomendaciones(token, controller.signal);
      if (controller.signal.aborted) return;
      setCriterio(recs.criterio);
      setEventos(recs.eventos);
      setStatusMessage(
        "Preferencias eliminadas. Se restableció el criterio predeterminado.",
      );
    } catch (cause: unknown) {
      if (controller.signal.aborted) return;
      if (cause instanceof RecommendationsError && cause.status === 401) {
        onInvalidSession();
        return;
      }
      setFormError("No se pudieron eliminar las preferencias. Intentá nuevamente.");
    } finally {
      if (!controller.signal.aborted) {
        setBusyKey((curr) => (curr === scopeKey ? null : curr));
      }
    }
  }

  return (
    <section className="prefs-screen" aria-label="Preferencias y recomendados">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Recomendaciones personalizadas</p>
          <h1>Preferencias y recomendados</h1>
          <p className="lead">
            Configurá tus intereses para ordenar los próximos eventos disponibles según tu perfil.
          </p>
        </div>
        <span className="assistant-demo" role="status">
          {CRITERIO_LABELS[criterio]}
        </span>
      </div>

      <p className="notice">
        Esta vista es privada por cuenta de cliente. Sin preferencias explícitas se usa tu
        historial de compras; si no tenés historial, se muestran próximos eventos disponibles.
      </p>

      {loading ? (
        <div className="panel">
          <p className="state" role="status">
            Cargando preferencias y recomendaciones...
          </p>
        </div>
      ) : error ? (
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
      ) : (
        <div className="prefs-layout">
          <form className="panel form" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <h2>Tus preferencias</h2>
            <label className="field">
              Texto o interés
              <input
                type="text"
                placeholder="Ej. música, feria, teatro"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
            </label>
            <label className="field">
              Lugar o ciudad
              <input
                type="text"
                placeholder="Ej. Córdoba, Rosario"
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
              />
            </label>
            <div className="editor-grid">
              <label className="field">
                Fecha desde
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                />
              </label>
              <label className="field">
                Fecha hasta
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                />
              </label>
            </div>
            <label className="field">
              Tipo de modalidad
              <select
                value={tipoModalidad}
                onChange={(e) => setTipoModalidad(e.target.value as "" | ModalidadTipo)}
              >
                <option value="">Cualquiera</option>
                <option value="general">General</option>
                <option value="numerado">Numerada</option>
              </select>
            </label>

            {formError && (
              <p className="notice notice-error" role="alert">
                {formError}
              </p>
            )}
            {statusMessage && (
              <p className="notice notice-success" role="status">
                {statusMessage}
              </p>
            )}

            <div className="prefs-actions">
              <button type="submit" className="button button-primary" disabled={busy}>
                {busy ? "Guardando..." : "Guardar preferencias"}
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => void handleReset()}
              >
                Restablecer (usar historial)
              </button>
            </div>
          </form>

          <div className="prefs-results">
            <div className="section-heading">
              <h2>Recomendados para vos</h2>
              <span className="state">Disponibilidad verificada</span>
            </div>

            {eventos.length === 0 ? (
              <div className="panel notice-panel">
                <p className="state">
                  No hay próximos eventos disponibles para recomendar en este momento.
                </p>
                <div className="role-actions">
                  <a
                    className="button button-primary"
                    href="#catalogo"
                    onClick={() => onExploreCatalog()}
                  >
                    Explorar catálogo
                  </a>
                </div>
              </div>
            ) : (
              <div className="recommended-list">
                {eventos.map((ev) => {
                  const badge = formatDateBadge(ev.fecha);
                  const modalidadesLabel = ev.modalidades
                    .map((m) => `${m.nombre} (${m.tipo === "numerado" ? "Numerada" : "General"})`)
                    .join(", ");
                  const eventHash = `#eventos/${encodeURIComponent(ev.id)}`;
                  return (
                    <a
                      key={ev.id}
                      className="purchase-card rec-card"
                      href={eventHash}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectEvento(ev.id);
                      }}
                    >
                      <div className="purchase-date" aria-hidden="true">
                        <strong>{badge.day}</strong>
                        <span>{badge.month}</span>
                      </div>
                      <div className="purchase-body">
                        <span className="badge">Disponibilidad verificada</span>
                        <h3>{ev.nombre}</h3>
                        <p>
                          {formatEventDate(ev.fecha)} ·{" "}
                          {formatLocation(ev.ciudad, ev.provincia)} · {ev.venue}
                        </p>
                        <p>Modalidades: {modalidadesLabel}</p>
                      </div>
                      <span className="button-link">Ver evento ↗</span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
