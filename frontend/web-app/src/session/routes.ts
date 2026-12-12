export type AppRoute =
  | { kind: "catalogo" }
  | { kind: "detalle"; eventoId: string }
  | { kind: "acceso"; mode: "login" | "register" }
  | { kind: "cuenta" }
  | { kind: "admin" }
  | { kind: "organizador" }
  | { kind: "editar"; eventoId?: string }
  | {
      kind: "section";
      hash: "#preferencias" | "#entradas" | "#compra" | "#asistente";
      title: string;
      eyebrow: string;
      description: string;
      protected: boolean;
    };

export function parseRoute(hash: string): AppRoute {
  const clean = hash.trim();
  if (!clean || clean === "#" || clean === "#catalogo" || clean === "#proximos") {
    return { kind: "catalogo" };
  }

  for (const prefix of ["#eventos/", "#detalle/"]) {
    if (clean.startsWith(prefix)) {
      const rawId = clean.slice(prefix.length).trim();
      if (rawId) {
        try {
          return { kind: "detalle", eventoId: decodeURIComponent(rawId) };
        } catch {
          return { kind: "detalle", eventoId: rawId };
        }
      }
    }
  }

  if (clean === "#acceso") return { kind: "acceso", mode: "login" };
  if (clean === "#registro") return { kind: "acceso", mode: "register" };
  if (clean === "#cuenta") return { kind: "cuenta" };
  if (clean === "#admin") return { kind: "admin" };

  if (clean === "#preferencias") {
    return {
      kind: "section",
      hash: "#preferencias",
      eyebrow: "Recomendaciones personalizadas",
      title: "Preferencias y recomendados",
      description: "Esta vista integrará tus preferencias de interés y eventos recomendados.",
      protected: true,
    };
  }
  if (clean === "#entradas" || clean === "#mis-entradas") {
    return {
      kind: "section",
      hash: "#entradas",
      eyebrow: "Tu próxima salida",
      title: "Mis entradas",
      description: "Esta vista integrará el historial de tus entradas confirmadas.",
      protected: true,
    };
  }
  if (clean === "#organizador") {
    return { kind: "organizador" };
  }
  if (clean === "#editar") {
    return { kind: "editar" };
  }
  if (clean.startsWith("#editar/")) {
    const rawId = clean.slice("#editar/".length).trim();
    if (rawId) {
      try {
        return { kind: "editar", eventoId: decodeURIComponent(rawId) };
      } catch {
        return { kind: "editar", eventoId: rawId };
      }
    }
    return { kind: "editar" };
  }
  if (clean === "#compra") {
    return {
      kind: "section",
      hash: "#compra",
      eyebrow: "Proceso de compra",
      title: "Compra de entradas",
      description: "Seleccioná un evento desde el catálogo antes de iniciar una compra.",
      protected: true,
    };
  }
  if (clean === "#asistente") {
    return {
      kind: "section",
      hash: "#asistente",
      eyebrow: "Búsqueda asistida",
      title: "Asistente Ticket+",
      description: "El asistente conversacional estará disponible próximamente en esta sección.",
      protected: false,
    };
  }

  return { kind: "catalogo" };
}

export function isProtectedRoute(route: AppRoute): boolean {
  if (
    route.kind === "cuenta" ||
    route.kind === "admin" ||
    route.kind === "organizador" ||
    route.kind === "editar"
  ) {
    return true;
  }
  if (route.kind === "section") return route.protected;
  return false;
}

export function canonicalHash(route: AppRoute): string {
  switch (route.kind) {
    case "catalogo":
      return "#catalogo";
    case "detalle":
      return `#eventos/${encodeURIComponent(route.eventoId)}`;
    case "acceso":
      return route.mode === "register" ? "#registro" : "#acceso";
    case "cuenta":
      return "#cuenta";
    case "admin":
      return "#admin";
    case "organizador":
      return "#organizador";
    case "editar":
      return route.eventoId ? `#editar/${encodeURIComponent(route.eventoId)}` : "#editar";
    case "section":
      return route.hash;
  }
}

export function protectedRouteNotice(route: AppRoute): string {
  if (route.kind === "section" && route.hash === "#compra") {
    return "Iniciá sesión como cliente para continuar con la compra.";
  }
  if (route.kind === "organizador" || route.kind === "editar") {
    return "Iniciá sesión como organizador habilitado para gestionar eventos.";
  }
  if (route.kind === "admin") {
    return "Iniciá sesión como administrador para acceder al panel de administración.";
  }
  return "Iniciá sesión para continuar en la sección solicitada.";
}
