type Props = {
  onNavigate?: (hash: string) => void;
};

export default function Footer({ onNavigate }: Props) {
  return (
    <footer className="app-footer">
      <a
        className="brand"
        href="#catalogo"
        aria-label="Ticket+, ir a inicio"
        onClick={() => onNavigate?.("#catalogo")}
      >
        <span className="brand-mark" aria-hidden="true">T</span>
        <span>Ticket+</span>
      </a>
      <span>Eventos y entradas en un solo lugar.</span>
      <span>Plataforma de eventos</span>
    </footer>
  );
}
