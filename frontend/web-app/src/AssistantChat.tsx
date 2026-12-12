import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AssistantRequestError,
  sendAssistantMessage,
  type AssistantEvent,
  type AssistantOption,
  type AssistantResponse,
} from "./assistant";
import EventCard from "./EventCard";

type Props = {
  accessToken?: string;
  onInvalidSession: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type ChatEntry = {
  id: number;
  role: "user" | "assistant";
  text: string;
  events?: AssistantEvent[];
  options?: AssistantOption[];
  conversationId?: string;
  state?: AssistantResponse["estado"];
};

const suggestions = [
  "¿Qué eventos hay este fin de semana en Córdoba?",
  "Busco música en Rosario",
  "¿Qué puedo ver en Buenos Aires este mes?",
];

export default function AssistantChat({ accessToken, onInvalidSession, open, onOpenChange }: Props) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nextId = useRef(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const wasAuthenticated = useRef(Boolean(accessToken));
  const sessionRevision = useRef(0);

  useLayoutEffect(() => {
    const isAuthenticated = Boolean(accessToken);
    if (wasAuthenticated.current !== isAuthenticated) {
      sessionRevision.current += 1;
      setEntries([]);
      setDraft("");
      setConversationId(null);
      setError("");
      setBusy(false);
      wasAuthenticated.current = isAuthenticated;
    }
  }, [accessToken]);

  useEffect(() => {
    if (!open) return;
    messageInputRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, onOpenChange]);

  function appendEntry(entry: Omit<ChatEntry, "id">) {
    nextId.current += 1;
    setEntries((current) => [...current, { ...entry, id: nextId.current }]);
  }

  function appendResponse(response: AssistantResponse) {
    appendEntry({
      role: "assistant",
      text: response.mensaje,
      events: response.eventos,
      options: response.opciones,
      conversationId: response.conversacion_id,
      state: response.estado,
    });
    setConversationId(response.estado === "aclaracion" ? response.conversacion_id ?? null : null);
  }

  async function submitMessage(value: string) {
    const message = value.trim();
    if (!message || busy) return;
    const requestRevision = sessionRevision.current;

    setDraft("");
    setError("");
    setBusy(true);
    appendEntry({ role: "user", text: message });

    try {
      const response = await sendAssistantMessage(
        conversationId
          ? { conversacion_id: conversationId, mensaje: message }
          : { mensaje: message },
        accessToken,
      );
      if (requestRevision === sessionRevision.current) appendResponse(response);
    } catch (cause) {
      if (requestRevision !== sessionRevision.current) return;
      if (cause instanceof AssistantRequestError && cause.status === 401) {
        onInvalidSession();
        setError("La sesión venció. Iniciá sesión nuevamente.");
        return;
      }
      if (cause instanceof AssistantRequestError && cause.status === 403) {
        setError("Tu cuenta no tiene permisos para esta consulta.");
        return;
      }
      if (cause instanceof AssistantRequestError && cause.response) {
        appendResponse(cause.response);
      } else {
        setError("No se pudo enviar el mensaje. Revisá la conexión e intentá de nuevo.");
      }
    } finally {
      if (requestRevision === sessionRevision.current) setBusy(false);
    }
  }

  async function chooseOption(option: AssistantOption, id: string) {
    if (busy) return;
    const requestRevision = sessionRevision.current;
    setError("");
    setBusy(true);
    appendEntry({ role: "user", text: option.texto });
    try {
      const response = await sendAssistantMessage(
        { conversacion_id: id, opcion: option.id },
        accessToken,
      );
      if (requestRevision === sessionRevision.current) appendResponse(response);
    } catch (cause) {
      if (requestRevision !== sessionRevision.current) return;
      if (cause instanceof AssistantRequestError && cause.status === 401) {
        onInvalidSession();
        setError("La sesión venció. Iniciá sesión nuevamente.");
        return;
      }
      if (cause instanceof AssistantRequestError && cause.status === 403) {
        setError("Tu cuenta no tiene permisos para esta consulta.");
        return;
      }
      if (cause instanceof AssistantRequestError && cause.response) {
        appendResponse(cause.response);
      } else {
        setError("No se pudo enviar la opción. Intentá de nuevo.");
      }
    } finally {
      if (requestRevision === sessionRevision.current) setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage(draft);
  }

  return (
    <div
      className="assistant-widget"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          onOpenChange(false);
        }
      }}
    >
      {open && <section className="assistant-panel assistant-widget-panel" role="dialog" aria-modal="false" aria-labelledby="assistant-title">
          <div className="assistant-panel-heading">
            <div>
              <h2 id="assistant-title">Asistente Ticket+</h2>
              <p>{accessToken ? "Cuenta · Hasta 30 consultas por día" : "Visitante · Hasta 3 consultas por día"}</p>
            </div>
            <button className="assistant-close" type="button" aria-label="Cerrar asistente" onClick={() => onOpenChange(false)}>×</button>
          </div>

          <div className="assistant-thread" aria-live="polite" aria-relevant="additions text">
            {entries.length === 0 ? (
              <div className="assistant-welcome">
                <p>Hola. Te ayudo a encontrar eventos en el catálogo de Ticket+.</p>
                <div className="assistant-suggestions" aria-label="Consultas sugeridas">
                  {suggestions.map((suggestion) => (
                    <button
                      className="assistant-suggestion"
                      key={suggestion}
                      type="button"
                      disabled={busy}
                      onClick={() => void submitMessage(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              entries.map((entry) => (
                <div className={`assistant-message assistant-message-${entry.role}`} key={entry.id}>
                  <p className="assistant-message-copy">{entry.text}</p>
                  {((entry.state === "cuota_agotada" && !accessToken) ||
                    (entry.state === "aclaracion" && !accessToken && entry.text.includes("iniciá sesión"))) && (
                    <a className="assistant-login-link" href="#acceso">Iniciar sesión</a>
                  )}
                  {entry.events && entry.events.length > 0 && (
                    <div className="assistant-events">
                      {entry.events.map((event) => <EventCard event={event} key={event.id} />)}
                    </div>
                  )}
                  {entry.options && entry.options.length > 0 && entry.conversationId && (
                    <div className="assistant-options" aria-label="Elegí una opción">
                      {entry.options.map((option) => (
                        <button
                          className="button button-secondary"
                          key={option.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void chooseOption(option, entry.conversationId!)}
                        >
                          {option.texto}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {busy && <p className="assistant-progress" role="status">Buscando en el catálogo…</p>}
            {error && <p className="notice notice-error" role="alert">{error}</p>}
          </div>

          <div className="assistant-quota-banner">
            <strong>{accessToken ? "Consultas de cuenta" : "Consultas de visitante"}</strong>
            <span>{accessToken ? "Tenés hasta 30 respuestas diarias." : <>Tenés hasta 3 respuestas diarias. <a href="#acceso">Iniciá sesión</a> para acceder a la cuota de cuenta.</>}</span>
          </div>
          <form className="assistant-composer" onSubmit={submit}>
            <label className="visually-hidden" htmlFor="assistant-message">Escribí tu consulta</label>
            <input
              ref={messageInputRef}
              id="assistant-message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Por ejemplo: música en Rosario este sábado"
              maxLength={2000}
              disabled={busy}
            />
            <button className="button button-primary" type="submit" disabled={busy || !draft.trim()}>
              Enviar
            </button>
          </form>
          <p className="assistant-privacy-note">El asistente usa el catálogo de eventos; no confirma disponibilidad ni realiza compras.</p>
        </section>
      }
      <button
        ref={triggerRef}
        className="assistant-launcher"
        type="button"
        aria-label={open ? "Cerrar asistente" : "Abrir asistente"}
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
        <span>Asistente</span>
      </button>
    </div>
  );
}
