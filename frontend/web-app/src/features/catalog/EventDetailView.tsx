import { useEffect, useRef, useState } from "react";
import {
  EventsError,
  getEventoDetalle,
  getModalidadDisponibilidad,
  type EventoDetalle,
} from "../../api/events";
import { createIdempotencyKey, type PendingPurchase } from "../purchases/types";
import EventPoster from "./EventPoster";
import { formatEventDate, formatLocation, formatPrice } from "./format";

type Props = {
  eventoId: string;
  isAuthenticated: boolean;
  hasActiveCustomer?: boolean;
  checkingCustomerRole?: boolean;
  onBack: () => void;
  onRequireAuth: (returnHash: string) => void;
  onContinuePurchase?: (selection: PendingPurchase) => void;
};

type AvailabilityMap = Record<string, number | null>;

export default function EventDetailView({
  eventoId,
  isAuthenticated,
  hasActiveCustomer = true,
  checkingCustomerRole = false,
  onBack,
  onRequireAuth,
  onContinuePurchase,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    detail: EventoDetalle;
    availability: AvailabilityMap;
  } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [selectedModalidadId, setSelectedModalidadId] = useState<string | null>(null);
  const [selectedAsientoId, setSelectedAsientoId] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState("");
  const selectionErrorRef = useRef<HTMLParagraphElement | null>(null);

  const requestKey = `${eventoId}:${refreshTick}`;
  const detail = snapshot?.key === requestKey ? snapshot.detail : null;
  const availability = snapshot?.key === requestKey ? snapshot.availability : {};
  const error = failure?.key === requestKey ? failure.message : "";
  const loading = !detail && !error;

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      const initialDetail = await getEventoDetalle(eventoId, controller.signal);
      const entries = await Promise.all(
        initialDetail.modalidades.map(async (mod) => {
          try {
            const res = await getModalidadDisponibilidad(
              eventoId,
              mod.id,
              controller.signal,
            );
            return [mod.id, res.disponibles] as const;
          } catch {
            return [mod.id, null] as const;
          }
        }),
      );
      if (controller.signal.aborted) return;

      const availMap: AvailabilityMap = Object.fromEntries(entries);
      // En numeradas /disponibilidad ejecuta limpieza de reservas vencidas; reconsultamos
      // siempre el detalle para evitar mapas obsoletos aunque el total de libres no cambie.
      const hasNumberedModality = initialDetail.modalidades.some(
        (mod) => mod.tipo === "numerado",
      );

      const finalDetail = hasNumberedModality
        ? await getEventoDetalle(eventoId, controller.signal)
        : initialDetail;
      if (controller.signal.aborted) return;

      setSnapshot({ key: requestKey, detail: finalDetail, availability: availMap });
      setFailure((current) => (current?.key === requestKey ? null : current));
    }

    load().catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setSnapshot((current) => (current?.key === requestKey ? null : current));
      if (cause instanceof EventsError && (cause.status === 400 || cause.status === 404)) {
        setFailure({
          key: requestKey,
          message: "El evento solicitado no existe o no está disponible.",
        });
      } else {
        setFailure({
          key: requestKey,
          message: "No se pudo consultar el detalle del evento. Intente nuevamente.",
        });
      }
    });

    return () => controller.abort();
  }, [eventoId, requestKey]);

  const activeModalidad =
    detail?.modalidades.find((mod) => mod.id === selectedModalidadId) ??
    detail?.modalidades[0] ??
    null;

  const activeAvailability =
    activeModalidad ? availability[activeModalidad.id] ?? null : null;

  const selectedSeatInfo = (() => {
    if (!activeModalidad || activeModalidad.tipo !== "numerado" || !selectedAsientoId) {
      return null;
    }
    for (const sector of activeModalidad.sectores) {
      const seat = sector.asientos.find((item) => item.id === selectedAsientoId);
      if (seat && seat.estado === "libre") {
        return {
          sector,
          asiento: seat,
          label: `${sector.nombre} · ${seat.fila}${seat.numero}`,
        };
      }
    }
    return null;
  })();
  const selectedSeatLabel = selectedSeatInfo?.label ?? null;

  function handleContinuePurchase() {
    if (!detail || !activeModalidad) return;
    if (activeModalidad.tipo === "numerado" && !selectedSeatInfo) {
      setSelectionError("Elegí un asiento para continuar.");
      requestAnimationFrame(() => selectionErrorRef.current?.focus());
      return;
    }
    setSelectionError("");
    const precio =
      activeModalidad.tipo === "numerado"
        ? selectedSeatInfo?.sector.precio ?? null
        : activeModalidad.precio;

    onContinuePurchase?.({
      evento: detail,
      modalidad: activeModalidad,
      sectorNombre: selectedSeatInfo?.sector.nombre ?? null,
      asientoId: selectedSeatInfo?.asiento.id ?? null,
      asientoLabel: selectedSeatInfo
        ? `${selectedSeatInfo.asiento.fila}${selectedSeatInfo.asiento.numero}`
        : null,
      precio,
      idempotencyKey: createIdempotencyKey(),
    });
  }

  const returnHash = `#eventos/${encodeURIComponent(eventoId)}`;

  return (
    <section className="detail-screen" aria-label="Detalle del evento">
      <a className="button-link back-link" href="#catalogo" onClick={() => onBack()}>
        ← Volver a eventos
      </a>

      {loading && (
        <p className="state" role="status">
          Consultando detalle y disponibilidad en vivo...
        </p>
      )}

      {!loading && error && (
        <div className="panel notice-panel">
          <p className="notice notice-error" role="alert">
            {error}
          </p>
          <div className="role-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setRefreshTick((current) => current + 1)}
            >
              Reintentar
            </button>
            <a className="button button-primary" href="#catalogo" onClick={() => onBack()}>
              Ir al catálogo
            </a>
          </div>
        </div>
      )}

      {!loading && !error && detail && (
        <>
          <div className="detail-hero">
            <div className="detail-copy">
              <div className="detail-status-row">
                <span className="badge">{detail.activo ? "Evento activo" : "Inactivo"}</span>
                <span className="state">Disponibilidad en vivo</span>
              </div>
              <h1>{detail.nombre}</h1>
              {detail.descripcion && <p className="detail-lead">{detail.descripcion}</p>}
              <dl className="event-facts">
                <div>
                  <dt>Fecha y hora</dt>
                  <dd>{formatEventDate(detail.fecha)}</dd>
                </div>
                <div>
                  <dt>Ubicación</dt>
                  <dd>{formatLocation(detail.ciudad, detail.provincia)}</dd>
                </div>
                <div>
                  <dt>Lugar</dt>
                  <dd>{detail.venue}</dd>
                </div>
              </dl>
            </div>
            <EventPoster
              nombre={detail.nombre}
              imagenUrl={detail.imagen_url}
              subtitle={formatLocation(detail.ciudad, detail.provincia)}
              className="detail-poster"
            />
          </div>

          <div className="panel detail-inventory">
            <div className="detail-inventory-head">
              <div>
                <h2>Modalidades y disponibilidad</h2>
                <p>Consultado en vivo desde el inventario de Eventos.</p>
              </div>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setRefreshTick((current) => current + 1)}
              >
                Actualizar disponibilidad
              </button>
            </div>

            {!detail.activo && (
              <p className="notice notice-error" role="status">
                Este evento fue dado de baja y no admite nuevas compras.
              </p>
            )}

            <div className="choice-list" role="radiogroup" aria-label="Modalidades de entrada">
              {detail.modalidades.map((mod) => {
                const modAvail = availability[mod.id] ?? null;
                const isSelected = activeModalidad?.id === mod.id;
                const precioDisplay =
                  mod.tipo === "general"
                    ? formatPrice(mod.precio)
                    : mod.sectores.length > 0
                      ? `Desde ${formatPrice(
                          String(Math.min(...mod.sectores.map((s) => Number(s.precio)))),
                        )}`
                      : "";
                return (
                  <label
                    key={mod.id}
                    className={`choice${isSelected ? " choice-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="modalidad"
                      value={mod.id}
                      checked={isSelected}
                      onChange={() => {
                        setSelectedModalidadId(mod.id);
                        setSelectedAsientoId(null);
                        setSelectionError("");
                      }}
                    />
                    <span>
                      <strong>{mod.nombre}</strong>
                      <small>
                        {mod.tipo === "general" ? "Entrada general" : "Entrada numerada"} ·{" "}
                        {modAvail !== null
                          ? `${modAvail} disponible${modAvail === 1 ? "" : "s"}`
                          : "Disponibilidad no confirmada"}
                      </small>
                    </span>
                    <b>{precioDisplay}</b>
                  </label>
                );
              })}
            </div>

            {activeModalidad && (
              <p className="state availability-summary" role="status">
                Disponibles ahora ({activeModalidad.nombre}):{" "}
                {activeAvailability !== null ? activeAvailability : "sin confirmar"}
              </p>
            )}

            {activeModalidad?.tipo === "numerado" && (
              <div className="seat-picker">
                <h3>Sectores y asientos</h3>
                {activeModalidad.sectores.map((sector) => (
                  <div key={sector.id} className="sector-block">
                    <div className="sector-head">
                      <strong>{sector.nombre}</strong>
                      <span>{formatPrice(sector.precio)}</span>
                    </div>
                    <div
                      className="seats"
                      role="group"
                      aria-label={`Asientos de ${sector.nombre}`}
                    >
                      {sector.asientos.map((asiento) => {
                        const code = `${asiento.fila}${asiento.numero}`;
                        const isFree = asiento.estado === "libre";
                        const isSelected = isFree && selectedAsientoId === asiento.id;
                        return (
                          <button
                            key={asiento.id}
                            type="button"
                            disabled={!isFree || !detail.activo}
                            aria-pressed={isFree ? isSelected : undefined}
                            aria-label={
                              isFree
                                ? `Asiento ${code} libre`
                                : `Asiento ${code} ${asiento.estado}`
                            }
                            className={[
                              "seat-btn",
                              asiento.estado === "reservado" ? "seat-reserved" : "",
                              asiento.estado === "vendido" ? "seat-sold" : "",
                              isSelected ? "seat-selected" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            onClick={() => {
                              setSelectedAsientoId((curr) =>
                                curr === asiento.id ? null : asiento.id,
                              );
                              setSelectionError("");
                            }}
                          >
                            {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <p className="field-hint">
                  Libre (blanco) · Reservado temporalmente (amarillo) · Vendido (gris)
                  {selectedSeatLabel ? ` · Seleccionado: ${selectedSeatLabel}` : ""}
                </p>
              </div>
            )}

            {detail.activo && (
              <>
                {selectionError && (
                  <p
                    ref={selectionErrorRef}
                    className="notice notice-error"
                    role="alert"
                    tabIndex={-1}
                  >
                    {selectionError}
                  </p>
                )}
                <div className="panel-footer">
                  {!isAuthenticated ? (
                    <>
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={() => onRequireAuth(returnHash)}
                      >
                        Ingresar para continuar
                      </button>
                      <span>
                        Al iniciar sesión volverás a este evento sin ejecutar compras automáticas.
                      </span>
                    </>
                  ) : checkingCustomerRole ? (
                    <>
                      <button type="button" className="button button-primary" disabled>
                        Verificando permisos...
                      </button>
                      <span>Consultando los roles vigentes de tu cuenta.</span>
                    </>
                  ) : !hasActiveCustomer ? (
                    <>
                      <span className="notice notice-error" role="alert">
                        Necesitás el rol de cliente activo para comprar entradas.
                      </span>
                      <a className="button button-secondary" href="#cuenta">
                        Ir a mi cuenta
                      </a>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={!activeModalidad || activeAvailability === 0}
                        onClick={handleContinuePurchase}
                      >
                        Continuar con la compra
                      </button>
                      <span>
                        {activeAvailability === 0
                          ? "Sin cupo o asientos disponibles para esta modalidad."
                          : "Revisarás el resumen antes de confirmar tu entrada."}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
