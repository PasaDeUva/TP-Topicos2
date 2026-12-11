import { useEffect, useState, type FormEvent } from "react";
import {
  createEvento,
  EventsError,
  getEventoDetalle,
  updateEvento,
  type EventoInput,
  type EventoUpdateInput,
} from "../../api/events";
import {
  buildEventoPayload,
  createEmptyDraftEvento,
  createEmptyModalidad,
  createEmptySector,
  draftFromEventoDetalle,
  findInheritedDuplicateSectorModalities,
  formatSeatsSummary,
  type DraftEvento,
  type DraftModalidad,
  type DraftSector,
} from "./eventForm";

type Props = {
  token: string;
  accountId: string;
  eventoId?: string;
  onInvalidSession: () => void;
  onBack: () => void;
  onSaved: (message: string) => void;
};

export default function EventEditorView({
  token,
  accountId,
  eventoId,
  onInvalidSession,
  onBack,
  onSaved,
}: Props) {
  const isEdit = Boolean(eventoId);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(isEdit ? null : "create");
  const [loadFailure, setLoadFailure] = useState<{ key: string; message: string } | null>(null);
  const [hadOriginalLocation, setHadOriginalLocation] = useState(false);
  const [draft, setDraft] = useState<DraftEvento>(() => createEmptyDraftEvento());
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);

  const requestKey = eventoId ? `${eventoId}:${accountId}:${refreshTick}` : "create";

  useEffect(() => {
    if (!eventoId) return;

    const controller = new AbortController();

    getEventoDetalle(eventoId, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return;
        if (detail.owner_id !== accountId) {
          setLoadFailure({
            key: requestKey,
            message: "No tenés permisos para editar este evento o no pertenece a tu cuenta.",
          });
          setLoadedKey(requestKey);
          return;
        }
        setHadOriginalLocation(Boolean(detail.ciudad && detail.provincia));
        setDraft(draftFromEventoDetalle(detail));
        setLoadFailure((curr) => (curr?.key === requestKey ? null : curr));
        setLoadedKey(requestKey);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof EventsError && cause.status === 401) {
          onInvalidSession();
          return;
        }
        const message =
          cause instanceof EventsError && (cause.status === 400 || cause.status === 404)
            ? "El evento solicitado no existe o no está disponible."
            : "No se pudo cargar el evento para editar. Intentá nuevamente.";
        setLoadFailure({ key: requestKey, message });
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [accountId, eventoId, onInvalidSession, requestKey]);

  const loading = loadedKey !== requestKey;
  const loadError = loadFailure?.key === requestKey ? loadFailure.message : "";
  const inheritedDuplicates = isEdit ? findInheritedDuplicateSectorModalities(draft) : [];
  const hasInheritedDuplicates = inheritedDuplicates.length > 0;

  function updateModalidad(modKey: string, updater: (mod: DraftModalidad) => DraftModalidad) {
    setDraft((curr) => ({
      ...curr,
      modalidades: curr.modalidades.map((m) => (m.key === modKey ? updater(m) : m)),
    }));
  }

  function updateSector(
    modKey: string,
    secKey: string,
    updater: (sec: DraftSector) => DraftSector,
  ) {
    updateModalidad(modKey, (mod) => ({
      ...mod,
      sectores: mod.sectores.map((s) => (s.key === secKey ? updater(s) : s)),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    const built = buildEventoPayload(draft, isEdit, hadOriginalLocation);
    if (!built.ok) {
      setSubmitError(built.error);
      return;
    }

    setBusy(true);
    try {
      if (isEdit && eventoId) {
        await updateEvento(token, eventoId, built.payload as EventoUpdateInput);
        onSaved("Evento actualizado correctamente.");
      } else {
        await createEvento(token, built.payload as EventoInput);
        onSaved("Evento creado correctamente.");
      }
    } catch (cause: unknown) {
      if (cause instanceof EventsError && cause.status === 401) {
        onInvalidSession();
        return;
      }
      if (cause instanceof EventsError && cause.status === 409) {
        setSubmitError(
          "No se puede eliminar una modalidad porque ya tiene historial de reservas o ventas.",
        );
      } else if (cause instanceof EventsError && cause.status === 403) {
        setSubmitError("No tenés permisos de organizador habilitado para guardar este evento.");
      } else if (cause instanceof EventsError && cause.status === 404) {
        setSubmitError("El evento ya no existe o no pertenece a tu cuenta.");
      } else if (cause instanceof EventsError && cause.status === 400) {
        setSubmitError("Revisá los datos ingresados; el servidor rechazó la solicitud.");
      } else {
        setSubmitError("No se pudo guardar el evento. Intentá nuevamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="organizer-screen" id="editar" aria-label={isEdit ? "Editar evento" : "Crear evento"}>
      <a
        className="button-link back-link"
        href="#organizador"
        onClick={(event) => {
          event.preventDefault();
          onBack();
        }}
      >
        ← Volver a mis eventos
      </a>

      <div className="editor-header">
        <p className="eyebrow">Espacio de organización</p>
        <h1>{isEdit ? "Editar evento" : "Crear evento"}</h1>
        <p className="lead">
          Contanos lo esencial, su ubicación estructurada y cómo serán las entradas.
        </p>
      </div>

      {loading && (
        <p className="state" role="status">
          Cargando datos del evento...
        </p>
      )}

      {!loading && loadError && (
        <div className="panel notice-panel">
          <p className="notice notice-error" role="alert">
            {loadError}
          </p>
          <div className="role-actions">
            {eventoId && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setRefreshTick((curr) => curr + 1)}
              >
                Reintentar
              </button>
            )}
            <a
              className="button button-primary"
              href="#organizador"
              onClick={(event) => {
                event.preventDefault();
                onBack();
              }}
            >
              Volver a mis eventos
            </a>
          </div>
        </div>
      )}

      {!loading && !loadError && (
        <form className="panel editor-form" onSubmit={handleSubmit} noValidate>
          <h2>Información del evento</h2>
          <div className="editor-grid">
            <label className="field">
              Nombre
              <input
                type="text"
                required
                placeholder="Nombre del evento"
                value={draft.nombre}
                onChange={(e) => setDraft((c) => ({ ...c, nombre: e.target.value }))}
              />
            </label>
            <label className="field">
              Lugar
              <input
                type="text"
                required
                placeholder="Nombre del lugar"
                value={draft.venue}
                onChange={(e) => setDraft((c) => ({ ...c, venue: e.target.value }))}
              />
            </label>
            <label className="field">
              {isEdit && !hadOriginalLocation ? "Ciudad (opcional en eventos previos)" : "Ciudad (obligatoria)"}
              <input
                type="text"
                placeholder="Ej. Córdoba"
                value={draft.ciudad}
                onChange={(e) => setDraft((c) => ({ ...c, ciudad: e.target.value }))}
              />
            </label>
            <label className="field">
              {isEdit && !hadOriginalLocation ? "Provincia (opcional en eventos previos)" : "Provincia (obligatoria)"}
              <input
                type="text"
                placeholder="Ej. Córdoba"
                value={draft.provincia}
                onChange={(e) => setDraft((c) => ({ ...c, provincia: e.target.value }))}
              />
            </label>
            <label className="field">
              Fecha y hora
              <input
                type="datetime-local"
                required
                value={draft.fecha}
                onChange={(e) => setDraft((c) => ({ ...c, fecha: e.target.value }))}
              />
            </label>
            <label className="field">
              Imagen (URL opcional)
              <input
                type="url"
                placeholder="https://ejemplo.com/portada.jpg"
                value={draft.imagen_url}
                onChange={(e) => setDraft((c) => ({ ...c, imagen_url: e.target.value }))}
              />
            </label>
            <label className="field full-span">
              Descripción
              <input
                type="text"
                placeholder="Contá de qué se trata"
                value={draft.descripcion}
                onChange={(e) => setDraft((c) => ({ ...c, descripcion: e.target.value }))}
              />
            </label>
          </div>

          <div className="section-heading editor-modalities-head">
            <div>
              <h2>Modalidades de entrada</h2>
              <p>Podés combinar General y Numerado.</p>
            </div>
            <div className="role-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setDraft((c) => ({
                    ...c,
                    modalidades: [...c.modalidades, createEmptyModalidad("general")],
                  }))
                }
              >
                + Agregar general
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setDraft((c) => ({
                    ...c,
                    modalidades: [...c.modalidades, createEmptyModalidad("numerado")],
                  }))
                }
              >
                + Agregar numerada
              </button>
            </div>
          </div>

          {hasInheritedDuplicates && (
            <p className="notice notice-error" role="alert">
              No se puede guardar porque la modalidad existente &quot;{inheritedDuplicates.join('", "')}&quot;
              tiene sectores con nombres repetidos y el servidor actualiza precios por nombre.
            </p>
          )}

          <div className="modalities-stack">
            {draft.modalidades.map((mod, modIndex) => {
              const isExisting = Boolean(mod.id);
              return (
                <fieldset key={mod.key} className="modality-card">
                  <legend>
                    Modalidad {modIndex + 1} · {mod.tipo === "general" ? "General" : "Numerada"}
                    {isExisting ? " (existente)" : " (nueva)"}
                  </legend>

                  <div className="modality-head-row">
                    <div className="editor-grid modality-base-grid">
                      <label className="field">
                        Nombre de la modalidad
                        <input
                          type="text"
                          required
                          value={mod.nombre}
                          onChange={(e) =>
                            updateModalidad(mod.key, (m) => ({ ...m, nombre: e.target.value }))
                          }
                        />
                      </label>
                      <label className="field">
                        Tipo
                        <select
                          aria-label={`Tipo de modalidad ${modIndex + 1}`}
                          disabled={isExisting}
                          value={mod.tipo}
                          onChange={(e) => {
                            const nextTipo = e.target.value === "numerado" ? "numerado" : "general";
                            updateModalidad(mod.key, (m) => ({
                              ...m,
                              tipo: nextTipo,
                              precio: nextTipo === "general" ? m.precio || "12000" : "",
                              cupo: nextTipo === "general" ? m.cupo || "100" : "",
                              sectores:
                                nextTipo === "numerado"
                                  ? m.sectores.length > 0
                                    ? m.sectores
                                    : [createEmptySector()]
                                  : [],
                            }));
                          }}
                        >
                          <option value="general">General</option>
                          <option value="numerado">Numerado</option>
                        </select>
                      </label>
                    </div>
                    {draft.modalidades.length > 1 && (
                      <button
                        type="button"
                        className="button-link button-danger-link"
                        onClick={() =>
                          setDraft((c) => ({
                            ...c,
                            modalidades: c.modalidades.filter((m) => m.key !== mod.key),
                          }))
                        }
                      >
                        Quitar modalidad
                      </button>
                    )}
                  </div>

                  {mod.tipo === "general" ? (
                    <div className="editor-grid">
                      <label className="field">
                        Precio
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          placeholder="12000"
                          value={mod.precio}
                          onChange={(e) =>
                            updateModalidad(mod.key, (m) => ({ ...m, precio: e.target.value }))
                          }
                        />
                      </label>
                      <label className="field">
                        Cupo
                        <input
                          type="number"
                          min="0"
                          required
                          placeholder="100"
                          value={mod.cupo}
                          onChange={(e) =>
                            updateModalidad(mod.key, (m) => ({ ...m, cupo: e.target.value }))
                          }
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="sectors-stack">
                      <p className="notice">
                        {isExisting
                          ? "En una modalidad numerada existente podés editar su nombre y el precio de sus sectores; las filas y asientos existentes se conservan."
                          : "En modalidad numerada el precio se define por cada sector (con nombres únicos), junto con fila y asientos."}
                      </p>

                      {mod.sectores.map((sec, secIndex) => (
                        <div key={sec.key} className="sector-editor">
                          <div className="sector-editor-head">
                            <strong>Sector {secIndex + 1}</strong>
                            {!isExisting && mod.sectores.length > 1 && (
                              <button
                                type="button"
                                className="button-link button-danger-link"
                                onClick={() =>
                                  updateModalidad(mod.key, (m) => ({
                                    ...m,
                                    sectores: m.sectores.filter((s) => s.key !== sec.key),
                                  }))
                                }
                              >
                                Quitar sector
                              </button>
                            )}
                          </div>
                          <div className="editor-grid">
                            <label className="field">
                              Sector
                              <input
                                type="text"
                                readOnly={isExisting}
                                placeholder="Platea"
                                value={sec.nombre}
                                onChange={(e) =>
                                  updateSector(mod.key, sec.key, (s) => ({
                                    ...s,
                                    nombre: e.target.value,
                                  }))
                                }
                              />
                            </label>
                            <label className="field">
                              Precio del sector
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="18000"
                                value={sec.precio}
                                onChange={(e) =>
                                  updateSector(mod.key, sec.key, (s) => ({
                                    ...s,
                                    precio: e.target.value,
                                  }))
                                }
                              />
                            </label>
                            {isExisting && sec.lockedSeats ? (
                              <div className="field full-span">
                                <span>Asientos existentes (conservados)</span>
                                <p className="state">{formatSeatsSummary(sec.lockedSeats)}</p>
                              </div>
                            ) : (
                              <>
                                <label className="field">
                                  Fila
                                  <input
                                    type="text"
                                    placeholder="A"
                                    value={sec.fila}
                                    onChange={(e) =>
                                      updateSector(mod.key, sec.key, (s) => ({
                                        ...s,
                                        fila: e.target.value,
                                      }))
                                    }
                                  />
                                </label>
                                <label className="field">
                                  Asientos
                                  <input
                                    type="text"
                                    placeholder="1, 2, 3, 4, 5 o 1-5"
                                    value={sec.asientosRaw}
                                    onChange={(e) =>
                                      updateSector(mod.key, sec.key, (s) => ({
                                        ...s,
                                        asientosRaw: e.target.value,
                                      }))
                                    }
                                  />
                                </label>
                              </>
                            )}
                          </div>
                        </div>
                      ))}

                      {!isExisting && (
                        <div>
                          <button
                            type="button"
                            className="button button-secondary"
                            onClick={() =>
                              updateModalidad(mod.key, (m) => ({
                                ...m,
                                sectores: [...m.sectores, createEmptySector()],
                              }))
                            }
                          >
                            + Agregar sector
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </fieldset>
              );
            })}
          </div>

          {submitError && (
            <p className="notice notice-error" role="alert">
              {submitError}
            </p>
          )}

          <div className="panel-footer">
            <button
              className="button button-primary"
              type="submit"
              disabled={busy || hasInheritedDuplicates}
            >
              {busy ? "Guardando..." : "Guardar evento ↗"}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={onBack}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
