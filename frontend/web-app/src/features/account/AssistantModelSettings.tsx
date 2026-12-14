import { useEffect, useRef, useState } from "react";
import {
  AssistantModelsError,
  getAssistantModels,
  setAssistantModel,
  type AssistantModels,
} from "../../assistant";

type Props = {
  accountId: string;
  token: string;
  onInvalidSession: () => void;
};

export default function AssistantModelSettings({
  accountId,
  token,
  onInvalidSession,
}: Props) {
  const [snapshot, setSnapshot] = useState<{
    key: string;
    value: AssistantModels;
  } | null>(null);
  const [selection, setSelection] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const activeRequest = useRef<AbortController | null>(null);
  const requestKey = `${accountId}:${token}`;
  const models = snapshot?.key === requestKey ? snapshot.value : null;

  function refreshModels() {
    setSnapshot(null);
    setError("");
    setNotice("");
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;
    getAssistantModels(token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setSnapshot({ key: requestKey, value: result });
        setSelection(result.modelo_seleccionado ?? "");
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof AssistantModelsError && cause.status === 401) {
          onInvalidSession();
          return;
        }
        setError("No se pudo cargar la lista de modelos de Ollama. Intentá nuevamente.");
      });
    return () => {
      controller.abort();
      if (activeRequest.current === controller) activeRequest.current = null;
    };
  }, [accountId, onInvalidSession, requestKey, revision, token]);

  async function saveSelection() {
    const controller = activeRequest.current;
    if (!controller || controller.signal.aborted || !models) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await setAssistantModel(
        token,
        selection || null,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSnapshot({ key: requestKey, value: updated });
      setSelection(updated.modelo_seleccionado ?? "");
      setNotice("Se guardó el modelo de asistente para todos los usuarios.");
    } catch (cause: unknown) {
      if (controller.signal.aborted) return;
      if (cause instanceof AssistantModelsError && cause.status === 401) {
        onInvalidSession();
        return;
      }
      if (cause instanceof AssistantModelsError && cause.status === 422) {
        setError("Ese modelo ya no está instalado en Ollama. Actualizá la selección.");
      } else {
        setError("No se pudo guardar el modelo. Intentá nuevamente.");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (error && !models) {
    return (
      <section aria-label="Configuración del asistente">
        <p className="notice notice-error" role="alert">{error}</p>
        <button
          className="button button-secondary"
          type="button"
          onClick={refreshModels}
        >
          Reintentar
        </button>
      </section>
    );
  }

  if (!models) {
    return <p className="state" role="status">Cargando modelos de Ollama...</p>;
  }

  const savedSelection = models.modelo_seleccionado ?? "";

  return (
    <section className="assistant-model-settings" aria-label="Configuración del asistente">
      <div className="section-heading">
        <h3>Modelo del asistente</h3>
        <p>Elegí el modelo instalado en Ollama que usarán todos los usuarios.</p>
      </div>
      {models.modelos.length === 0 ? (
        <>
          <p className="notice notice-error" role="alert">
            Ollama no tiene modelos instalados. Descargá uno y volvé a intentar.
          </p>
          <button className="button button-secondary" type="button" onClick={refreshModels}>
            Actualizar modelos
          </button>
        </>
      ) : (
        <>
          <label className="field" htmlFor="assistant-model">
            Modelo local
            <select
              id="assistant-model"
              value={selection}
              disabled={busy}
              onChange={(event) => {
                setSelection(event.target.value);
                setNotice("");
                setError("");
              }}
            >
              <option value="">Predeterminado ({models.modelo_predeterminado})</option>
              {models.modelos.map((model) => (
                <option key={model} value={model}>{model}</option>
              ))}
            </select>
          </label>
          {!models.modelos.includes(models.modelo_predeterminado) && (
            <p className="field-hint">
              El modelo predeterminado no está instalado; elegí uno de la lista.
            </p>
          )}
          <div className="role-actions">
            <button
              className="button button-primary"
              type="button"
              disabled={busy || selection === savedSelection}
              onClick={() => void saveSelection()}
            >
              {busy ? "Guardando..." : "Guardar modelo"}
            </button>
          </div>
          {error && <>
            <p className="notice notice-error" role="alert">{error}</p>
            <button className="button button-secondary" type="button" onClick={refreshModels}>
              Actualizar modelos
            </button>
          </>}
          {notice && <p className="notice notice-success" role="status">{notice}</p>}
        </>
      )}
    </section>
  );
}
