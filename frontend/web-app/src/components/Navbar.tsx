import type { Account } from "../api/identity";

type NavItem = {
  href: string;
  label: string;
  icon: "home" | "sparkles" | "ticket" | "calendar" | "shield";
};

type Props = {
  isAuthenticated: boolean;
  account: Account | null;
  currentHash: string;
  onNavigate?: (hash: string) => void;
};

function NavIcon({ kind }: { kind: NavItem["icon"] }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (kind) {
    case "home":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
          <path d="M9 21v-6h6v6" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="m12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9Z" />
        </svg>
      );
    case "ticket":
      return (
        <svg {...common}>
          <path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" />
          <path d="M13 5v14" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        </svg>
      );
  }
}

function getActiveRoles(account: Account | null): Set<string> {
  if (!account) return new Set();
  return new Set(
    account.roles
      .filter((item) => item.status === "activo" || item.status === "habilitado")
      .map((item) => item.role),
  );
}

function getNavItems(isAuthenticated: boolean, activeRoles: Set<string>): NavItem[] {
  if (!isAuthenticated) {
    return [{ href: "#catalogo", label: "Eventos", icon: "home" }];
  }

  const items: NavItem[] = [];
  if (activeRoles.has("cliente") || activeRoles.size === 0) {
    items.push({ href: "#catalogo", label: "Eventos", icon: "home" });
  }
  if (activeRoles.has("cliente")) {
    items.push({ href: "#preferencias", label: "Recomendados", icon: "sparkles" });
    items.push({ href: "#entradas", label: "Mis entradas", icon: "ticket" });
  }
  if (activeRoles.has("organizador")) {
    items.push({ href: "#organizador", label: "Mis eventos", icon: "calendar" });
  }
  if (activeRoles.has("administrador")) {
    items.push({ href: "#admin", label: "Administración", icon: "shield" });
  }
  return items;
}

function getAccountLabel(isAuthenticated: boolean, activeRoles: Set<string>): string {
  if (!isAuthenticated) return "Ingresar";
  if (activeRoles.has("administrador")) return "Admin · Cuenta";
  if (activeRoles.has("organizador")) return "Organizador · Cuenta";
  if (activeRoles.has("cliente")) return "Cliente · Cuenta";
  return "Cuenta";
}

export default function Navbar({ isAuthenticated, account, currentHash, onNavigate }: Props) {
  const activeRoles = getActiveRoles(account);
  const navItems = getNavItems(isAuthenticated, activeRoles);
  const accountHref = isAuthenticated ? "#cuenta" : "#acceso";
  const accountLabel = getAccountLabel(isAuthenticated, activeRoles);

  return (
    <header className="app-header">
      <a
        className="brand"
        href="#catalogo"
        aria-label="Ticket+, ir a eventos"
        onClick={() => onNavigate?.("#catalogo")}
      >
        <span className="brand-mark" aria-hidden="true">T</span>
        <span>Ticket+</span>
      </a>
      <nav className="header-nav" aria-label="Navegación principal">
        {navItems.map((item) => {
          const isCurrent =
            currentHash === item.href ||
            (item.href === "#catalogo" &&
              (currentHash === "" || currentHash === "#" || currentHash === "#proximos")) ||
            (item.href === "#organizador" &&
              (currentHash === "#editar" || currentHash.startsWith("#editar/")));
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => onNavigate?.(item.href)}
            >
              <NavIcon kind={item.icon} />
              <span>{item.label}</span>
            </a>
          );
        })}
      </nav>
      <a
        className="account-pill"
        href={accountHref}
        aria-current={currentHash === accountHref ? "page" : undefined}
        onClick={() => onNavigate?.(accountHref)}
      >
        <span>{accountLabel}</span>
        <span aria-hidden="true">↗</span>
      </a>
    </header>
  );
}
