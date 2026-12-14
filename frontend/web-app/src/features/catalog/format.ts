const ARGENTINA_LOCALE = "es-AR";
const ARGENTINA_TIMEZONE = "America/Argentina/Buenos_Aires";

export function formatEventDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(ARGENTINA_LOCALE, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: ARGENTINA_TIMEZONE,
  }).format(parsed);
}

export function formatLocation(ciudad: string | null, provincia: string | null): string {
  if (ciudad && provincia) return `${ciudad}, ${provincia}`;
  if (ciudad) return ciudad;
  if (provincia) return provincia;
  return "Ubicación sin especificar";
}

export function formatPrice(raw: string | null): string {
  if (raw === null) return "";
  const numeric = Number(raw);
  if (Number.isNaN(numeric)) return `$ ${raw}`;
  return new Intl.NumberFormat(ARGENTINA_LOCALE, {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
  }).format(numeric);
}

export function eventInitials(nombre: string): string {
  const words = nombre.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "T+";
  return words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}
