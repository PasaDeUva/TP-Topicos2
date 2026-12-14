import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Navbar from "../src/components/Navbar";
import Footer from "../src/components/Footer";
import { canonicalHash, isProtectedRoute, parseRoute } from "../src/session/routes";

afterEach(() => {
  cleanup();
});

describe("Navbar and Footer", () => {
  it("shows visitor navigation and Ingresar link when unauthenticated", () => {
    render(<Navbar isAuthenticated={false} account={null} currentHash="#catalogo" />);

    expect(screen.getByRole("link", { name: "Ticket+, ir a eventos" }).getAttribute("href")).toBe("#catalogo");
    expect(screen.getByRole("link", { name: "Eventos" }).getAttribute("href")).toBe("#catalogo");
    expect(screen.getByRole("link", { name: "Eventos" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Ingresar/ }).getAttribute("href")).toBe("#acceso");
    expect(screen.queryByRole("link", { name: "Recomendados" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Mis eventos" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Administración" })).toBeNull();
  });

  it("shows client links and account pill when authenticated as cliente", () => {
    render(
      <Navbar
        isAuthenticated={true}
        account={{ account_id: "1", email: "c@example.com", roles: [{ role: "cliente", status: "activo" }] }}
        currentHash="#preferencias"
      />,
    );

    expect(screen.getByRole("link", { name: "Eventos" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Recomendados" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Mis entradas" }).getAttribute("href")).toBe("#entradas");
    expect(screen.getByRole("link", { name: /Cliente · Cuenta/ }).getAttribute("href")).toBe("#cuenta");
    expect(screen.queryByRole("link", { name: "Mis eventos" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Administración" })).toBeNull();
  });

  it("shows organizer and admin links only when those roles are active", () => {
    render(
      <Navbar
        isAuthenticated={true}
        account={{
          account_id: "2",
          email: "multi@example.com",
          roles: [
            { role: "organizador", status: "habilitado" },
            { role: "administrador", status: "activo" },
          ],
        }}
        currentHash="#admin"
      />,
    );

    expect(screen.getByRole("link", { name: "Mis eventos" }).getAttribute("href")).toBe("#organizador");
    expect(screen.getByRole("link", { name: "Administración" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Admin · Cuenta/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Recomendados" })).toBeNull();
  });

  it("marks Eventos as active when hash is empty (default home)", () => {
    render(<Navbar isAuthenticated={false} account={null} currentHash="" />);
    expect(screen.getByRole("link", { name: "Eventos" }).getAttribute("aria-current")).toBe("page");
  });

  it("renders the footer with home brand link and tagline", () => {
    render(<Footer />);
    const brand = screen.getByRole("link", { name: "Ticket+, ir a inicio" });
    expect(brand.getAttribute("href")).toBe("#catalogo");
    expect(screen.getByText("Eventos y entradas en un solo lugar.")).toBeTruthy();
  });

  it("keeps Mis eventos highlighted when navigating to #editar or #editar/:id", () => {
    const account = {
      account_id: "org-1",
      email: "org@example.com",
      roles: [{ role: "organizador", status: "habilitado" }],
    };

    const { rerender } = render(
      <Navbar isAuthenticated={true} account={account} currentHash="#editar" />,
    );
    expect(screen.getByRole("link", { name: "Mis eventos" }).getAttribute("aria-current")).toBe("page");

    rerender(
      <Navbar isAuthenticated={true} account={account} currentHash="#editar/ev-1" />,
    );
    expect(screen.getByRole("link", { name: "Mis eventos" }).getAttribute("aria-current")).toBe("page");
  });

  it("parses protected purchase routes (#compra, #confirmacion/:id, #entradas, #mis-entradas)", () => {
    const compra = parseRoute("#compra");
    expect(compra).toEqual({ kind: "compra" });
    expect(isProtectedRoute(compra)).toBe(true);
    expect(canonicalHash(compra)).toBe("#compra");

    const confirmacion = parseRoute("#confirmacion/cmp-1%202");
    expect(confirmacion).toEqual({ kind: "confirmacion", compraId: "cmp-1 2" });
    expect(isProtectedRoute(confirmacion)).toBe(true);
    expect(canonicalHash(confirmacion)).toBe("#confirmacion/cmp-1%202");

    const entradas = parseRoute("#entradas");
    expect(entradas).toEqual({ kind: "entradas" });
    expect(isProtectedRoute(entradas)).toBe(true);
    expect(canonicalHash(entradas)).toBe("#entradas");

    expect(parseRoute("#mis-entradas")).toEqual({ kind: "entradas" });
    expect(parseRoute("#confirmacion")).toEqual({ kind: "entradas" });
  });
});
