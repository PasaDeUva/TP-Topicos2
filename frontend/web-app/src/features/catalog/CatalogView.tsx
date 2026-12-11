import { useEffect, useState, type FormEvent } from "react";
import { EventsError, getCatalogo, type CatalogoPagina } from "../../api/events";
import EventPoster from "./EventPoster";
import { formatEventDate, formatLocation } from "./format";

type QueryState = {
  ciudad: string;
  provincia: string;
  fecha_desde: string;
  fecha_hasta: string;
  pagina: number;
};

type Props = {
  onSelectEvento?: (eventoId: string) => void;
};

const EMPTY_QUERY: QueryState = {
  ciudad: "",
  provincia: "",
  fecha_desde: "",
  fecha_hasta: "",
  pagina: 1,
};

export default function CatalogView({ onSelectEvento }: Props) {
  const [draftCiudad, setDraftCiudad] = useState("");
  const [draftProvincia, setDraftProvincia] = useState("");
  const [draftDesde, setDraftDesde] = useState("");
  const [draftHasta, setDraftHasta] = useState("");
  const [validationError, setValidationError] = useState("");
  const [query, setQuery] = useState<QueryState>(EMPTY_QUERY);
  const [refreshTick, setRefreshTick] = useState(0);
  const [snapshot, setSnapshot] = useState<{ key: string; data: CatalogoPagina } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  const requestKey = JSON.stringify({ query, refreshTick });
  const data = snapshot?.key === requestKey ? snapshot.data : null;
  const error = failure?.key === requestKey ? failure.message : "";
  const loading = !data && !error;

  useEffect(() => {
    const controller = new AbortController();
    getCatalogo(query, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setSnapshot({ key: requestKey, data: result });
          setFailure((current) => (current?.key === requestKey ? null : current));
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setSnapshot((current) => (current?.key === requestKey ? null : current));
        if (cause instanceof EventsError && cause.status === 400) {
          setFailure({
            key: requestKey,
            message: "Revisá los filtros ingresados y el rango de fechas (máximo 365 días).",
          });
        } else {
          setFailure({
            key: requestKey,
            message: "No se pudo consultar el catálogo de eventos. Intente nuevamente.",
          });
        }
      });
    return () => controller.abort();
  }, [query, requestKey]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftDesde && draftHasta) {
      if (draftDesde > draftHasta) {
        setValidationError("La fecha desde no puede ser posterior a la fecha hasta.");
        return;
      }
      const diffDays =
        (Date.parse(`${draftHasta}T00:00:00Z`) - Date.parse(`${draftDesde}T00:00:00Z`)) /
        86_400_000;
      if (diffDays > 365) {
        setValidationError("El intervalo de búsqueda no puede superar los 365 días.");
        return;
      }
    }
    setValidationError("");
    setQuery({
      ciudad: draftCiudad.trim(),
      provincia: draftProvincia.trim(),
      fecha_desde: draftDesde,
      fecha_hasta: draftHasta,
      pagina: 1,
    });
  }

  function resetFilters() {
    setDraftCiudad("");
    setDraftProvincia("");
    setDraftDesde("");
    setDraftHasta("");
    setValidationError("");
    setQuery(EMPTY_QUERY);
  }

  const pagina = data?.pagina ?? query.pagina;
  const totalPaginas = data?.total_paginas ?? 0;

  return (
    <section className="catalog-screen" id="catalogo" aria-label="Catálogo de eventos">
      <div className="catalog-hero">
        <div className="catalog-hero-copy">
          <p className="eyebrow">Eventos y entradas</p>
          <h1>Encontrá tu próximo evento.</h1>
          <p>Explorá la agenda pública filtrando por ciudad, provincia o fechas.</p>
        </div>
        <div className="intro-note">
          <strong>Catálogo descriptivo</strong>
          <span>La disponibilidad vigente de cupos y asientos se consulta al abrir cada evento.</span>
        </div>
      </div>

      <form className="catalog-filters" aria-label="Filtrar catálogo de eventos" onSubmit={applyFilters}>
        <label className="field">
          Ciudad
          <input
            type="text"
            placeholder="Ej. Córdoba"
            value={draftCiudad}
            onChange={(event) => setDraftCiudad(event.target.value)}
          />
        </label>
        <label className="field">
          Provincia
          <input
            type="text"
            placeholder="Ej. Córdoba"
            value={draftProvincia}
            onChange={(event) => setDraftProvincia(event.target.value)}
          />
        </label>
        <label className="field">
          Desde
          <input
            type="date"
            value={draftDesde}
            onChange={(event) => setDraftDesde(event.target.value)}
          />
        </label>
        <label className="field">
          Hasta
          <input
            type="date"
            value={draftHasta}
            onChange={(event) => setDraftHasta(event.target.value)}
          />
        </label>
        <div className="filter-actions">
          <button className="button button-primary" type="submit">
            Filtrar
          </button>
          <button className="button button-secondary" type="button" onClick={resetFilters}>
            Limpiar
          </button>
        </div>
      </form>

      {validationError && (
        <p className="notice notice-error" role="alert">
          {validationError}
        </p>
      )}
      {error && (
        <div className="notice notice-error" role="alert">
          <p>{error}</p>
          <button
            className="button-link"
            type="button"
            onClick={() => setRefreshTick((current) => current + 1)}
          >
            Reintentar
          </button>
        </div>
      )}
      {loading && (
        <p className="state" role="status">
          Cargando catálogo de eventos...
        </p>
      )}

      {!loading && !error && data && data.eventos.length === 0 && (
        <p className="empty-state">
          No encontramos eventos para los filtros seleccionados. Probá ampliar el rango o limpiar los filtros.
        </p>
      )}

      {!loading && !error && data && data.eventos.length > 0 && (
        <>
          <div className="event-grid">
            {data.eventos.map((evento) => {
              const location = formatLocation(evento.ciudad, evento.provincia);
              return (
                <a
                  key={evento.id}
                  className="event-card"
                  href={`#eventos/${encodeURIComponent(evento.id)}`}
                  onClick={() => onSelectEvento?.(evento.id)}
                >
                  <EventPoster
                    nombre={evento.nombre}
                    imagenUrl={evento.imagen_url}
                    subtitle={location}
                  />
                  <div className="event-card-body">
                    <span className="event-date">{formatEventDate(evento.fecha)}</span>
                    <h2>{evento.nombre}</h2>
                    <p className="event-location">
                      {location} · {evento.venue}
                    </p>
                    {evento.descripcion && (
                      <p className="event-description">{evento.descripcion}</p>
                    )}
                    <ul className="modality-badges" aria-label="Modalidades">
                      {evento.modalidades.map((modalidad) => (
                        <li key={modalidad.id} className="badge">
                          {modalidad.nombre} ({modalidad.tipo})
                        </li>
                      ))}
                    </ul>
                  </div>
                </a>
              );
            })}
          </div>

          <div className="pagination-bar" aria-label="Paginación del catálogo">
            <span className="state">
              Página {pagina} de {totalPaginas} · {data.eventos.length} evento
              {data.eventos.length === 1 ? "" : "s"}
            </span>
            <div className="pagination-controls">
              <button
                className="button button-secondary"
                type="button"
                disabled={pagina <= 1}
                onClick={() =>
                  setQuery((current) => ({ ...current, pagina: Math.max(1, current.pagina - 1) }))
                }
              >
                ← Anterior
              </button>
              <button
                className="button button-secondary"
                type="button"
                disabled={totalPaginas === 0 || pagina >= totalPaginas}
                onClick={() =>
                  setQuery((current) => ({ ...current, pagina: current.pagina + 1 }))
                }
              >
                Siguiente →
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
