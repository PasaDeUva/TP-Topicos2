import { useState } from "react";
import type { AssistantEvent } from "./assistant";

function formatEventDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(date);
}

export default function EventCard({ event }: { event: AssistantEvent }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="assistant-event">
      {event.imagen_url && !imageFailed ? (
        <img
          className="assistant-event-image"
          src={event.imagen_url}
          alt=""
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="assistant-event-image assistant-event-placeholder" aria-hidden="true">
          <span>Ticket+</span>
        </div>
      )}
      <div className="assistant-event-content">
        <time className="assistant-event-date" dateTime={event.fecha}>
          {formatEventDate(event.fecha)}
        </time>
        <h3>{event.nombre}</h3>
        <p className="assistant-event-location">
          {[event.lugar, event.ciudad, event.provincia].filter(Boolean).join(" · ")}
        </p>
        {event.descripcion && <p className="assistant-event-description">{event.descripcion}</p>}
        <a className="assistant-event-link" href={`#eventos/${encodeURIComponent(event.id)}`}>
          Ver detalle
        </a>
      </div>
    </article>
  );
}
