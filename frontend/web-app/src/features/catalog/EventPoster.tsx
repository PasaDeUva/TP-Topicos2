import { useState } from "react";
import { eventInitials } from "./format";

type Props = {
  nombre: string;
  imagenUrl: string | null;
  subtitle?: string;
  className?: string;
};

function isSafeImageUrl(value: string | null): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function EventPoster({ nombre, imagenUrl, subtitle, className = "event-art" }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canRenderImage = isSafeImageUrl(imagenUrl) && failedUrl !== imagenUrl;

  if (canRenderImage) {
    return (
      <div className={`${className} event-art-image`}>
        <img
          src={imagenUrl}
          alt={nombre}
          loading="lazy"
          onError={() => setFailedUrl(imagenUrl)}
        />
      </div>
    );
  }

  return (
    <div className={`${className} event-art-fallback`} aria-hidden="true">
      <span className="event-art-monogram">{eventInitials(nombre)}</span>
      <strong>{nombre}</strong>
      {subtitle && <small>{subtitle}</small>}
    </div>
  );
}
