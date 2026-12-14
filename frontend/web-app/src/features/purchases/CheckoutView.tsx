import { useState } from "react";
import { ComprasError, createCompra, type CompraOut } from "../../api/compras";
import { formatEventDate, formatLocation, formatPrice } from "../catalog/format";
import { formatTicketSummary, type PendingPurchase } from "./types";

type Props = {
  token: string;
  selection: PendingPurchase | null;
  onBackToEvent: (eventoId: string) => void;
  onExploreCatalog: () => void;
  onInvalidSession: () => void;
  onConfirmed: (compra: CompraOut) => void;
};

export default function CheckoutView({
  token,
  selection,
  onBackToEvent,
  onExploreCatalog,
  onInvalidSession,
  onConfirmed,
}: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isConflict?: boolean }>({ message: "" });

  if (!selection) {
    return (
      <section className="panel section-placeholder" aria-label="Resumen de compra">
        <a
          className="button-link back-link"
          href="#catalogo"
          onClick={() => onExploreCatalog()}
        >
          ← Volver a eventos
        </a>
        <p className="eyebrow">Proceso de compra</p>
        <h1>Seleccioná un evento</h1>
        <p className="lead">
          Elegí un evento y su modalidad desde el catálogo antes de iniciar una compra.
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
      </section>
    );
  }

  const { evento, modalidad, sectorNombre, asientoId, asientoLabel, precio, idempotencyKey } =
    selection;
  const ticketLabel = formatTicketSummary(modalidad.nombre, sectorNombre, asientoLabel);
  const formattedPrice = formatPrice(precio);
  const eventHash = `#eventos/${encodeURIComponent(evento.id)}`;

  async function handleConfirm() {
    setSubmitting(true);
    setError({ message: "" });
    try {
      const compra = await createCompra(
        token,
        {
          evento_id: evento.id,
          modalidad_id: modalidad.id,
          asiento_id: asientoId,
        },
        idempotencyKey,
      );
      onConfirmed(compra);
    } catch (cause: unknown) {
      if (cause instanceof ComprasError) {
        if (cause.status === 401) {
          onInvalidSession();
          return;
        }
        if (cause.status === 409) {
          setError({
            message:
              "El cupo o asiento seleccionado ya no está disponible. Volvé al evento para elegir otra opción.",
            isConflict: true,
          });
          return;
        }
        if (cause.status === 403) {
          setError({
            message: "Tu cuenta no tiene el rol de cliente activo para confirmar compras.",
          });
          return;
        }
        if (cause.status === 404) {
          setError({
            message: "El evento o la modalidad seleccionada ya no se encuentra disponible.",
          });
          return;
        }
      }
      setError({
        message:
          "No se pudo procesar la compra en este momento. Podés reintentar sin duplicar tu pedido.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-layout checkout-layout" aria-label="Resumen de compra">
      <aside className="intro">
        <a
          className="button-link back-link"
          href={eventHash}
          onClick={() => onBackToEvent(evento.id)}
        >
          ← Volver al evento
        </a>
        <span className="intro-line" aria-hidden="true" />
        <p className="eyebrow">Ya falta poco</p>
        <h1>Revisá tu entrada</h1>
        <p>Confirmá la selección para completar tu compra.</p>
        <div className="intro-note">
          <strong>Confirmación inmediata</strong>
          <span>Tu reserva y compra se registran directamente en el módulo de Compras.</span>
        </div>
      </aside>

      <div className="panel checkout-panel">
        <p className="eyebrow">Resumen de compra</p>
        <h2>{evento.nombre}</h2>
        <p className="checkout-meta">
          {formatEventDate(evento.fecha)}
          <br />
          {formatLocation(evento.ciudad, evento.provincia)} · {evento.venue}
        </p>

        <hr className="checkout-divider" />

        <div className="summary-line">
          <span>{ticketLabel}</span>
          <strong>{formattedPrice || "Sin precio"}</strong>
        </div>
        <div className="summary-line summary-total">
          <span>Total</span>
          <strong>{formattedPrice || "Sin precio"}</strong>
        </div>

        {error.message && (
          <div className="checkout-error-box">
            <p className="notice notice-error" role="alert">
              {error.message}
            </p>
            {error.isConflict && (
              <a
                className="button button-secondary"
                href={eventHash}
                onClick={() => onBackToEvent(evento.id)}
              >
                Volver al evento
              </a>
            )}
          </div>
        )}

        <button
          type="button"
          className="button button-primary button-full"
          disabled={submitting}
          onClick={() => void handleConfirm()}
        >
          {submitting ? "Confirmando..." : "Confirmar compra"}
        </button>
      </div>
    </section>
  );
}
