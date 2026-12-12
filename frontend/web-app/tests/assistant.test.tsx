import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AssistantChat from "../src/AssistantChat";
import App from "../src/App";
import initialRequest from "../../../contracts/assistant/initial-request.json";
import resultsResponse from "../../../contracts/assistant/results-response.json";
import weekendClarification from "../../../contracts/assistant/weekend-clarification-response.json";
import weekendChoiceRequest from "../../../contracts/assistant/weekend-choice-request.json";

vi.mock("../src/session/sessionCoordinator", async () => {
  const identity = await import("../src/api/identity");
  return {
    SessionCoordinator: class {
      restore() {
        return Promise.reject(new identity.IdentityError(401));
      }
      close() {}
    },
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("assistant chat", () => {
  it("ignores a delayed visitor response after the user signs in", async () => {
    let resolveVisitor!: (value: unknown) => void;
    const delayedVisitor = new Promise((resolve) => { resolveVisitor = resolve; });
    const fetchMock = vi.fn()
      .mockReturnValueOnce(delayedVisitor)
      .mockResolvedValueOnce({ ok: true, json: async () => resultsResponse });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const props = { onInvalidSession: vi.fn(), open: true, onOpenChange: vi.fn() };
    const view = render(<AssistantChat {...props} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos en Córdoba");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    view.rerender(<AssistantChat {...props} accessToken="account-token" />);

    await act(async () => {
      resolveVisitor({ ok: true, json: async () => weekendClarification });
      await delayedVisitor;
    });

    expect(screen.queryByRole("button", { name: "El siguiente (18/12–20/12)" })).toBeNull();
    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos en Rosario");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("heading", { name: "Festival" })).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ mensaje: "Eventos en Rosario" });
  });

  it("sends a message and renders an event from the catalog", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => resultsResponse,
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AssistantChat accessToken="access-token" onInvalidSession={() => undefined} open onOpenChange={() => undefined} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), initialRequest.mensaje);
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByRole("heading", { name: "Festival" })).toBeTruthy();
    const detailLink = screen.getByRole("link", { name: "Ver detalle" });
    expect(detailLink.getAttribute("href")).toBe("#eventos/event-1");
    expect(fetchMock).toHaveBeenCalledWith(
      "/asistente/mensajes",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: expect.objectContaining({ Authorization: "Bearer access-token" }),
        body: JSON.stringify(initialRequest),
      }),
    );
  });

  it("continues an ambiguous weekend using the selected option", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...weekendClarification,
          opciones: [weekendClarification.opciones[1]],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          estado: "sin_resultados",
          mensaje: "No encontré eventos con esos criterios.",
          opciones: [],
          eventos: [],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AssistantChat onInvalidSession={() => undefined} open onOpenChange={() => undefined} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos este fin de semana");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await user.click(await screen.findByRole("button", { name: "El siguiente (18/12–20/12)" }));

    expect(await screen.findByText("No encontré eventos con esos criterios.")).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(weekendChoiceRequest);
  });

  it("clears a visitor conversation when the session becomes authenticated", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...weekendClarification,
          opciones: [weekendClarification.opciones[1]],
        }),
      }),
    );
    const user = userEvent.setup();
    const props = { onInvalidSession: () => undefined, open: true, onOpenChange: () => undefined };
    const view = render(<AssistantChat {...props} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos este fin de semana");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("button", { name: "El siguiente (18/12–20/12)" })).toBeTruthy();

    view.rerender(<AssistantChat {...props} accessToken="client-token" />);

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "El siguiente (18/12–20/12)" })).toBeNull();
    });
    expect(screen.getByText("Hola. Te ayudo a encontrar eventos en el catálogo de Ticket+."))
      .toBeTruthy();
  });

  it("closes the widget when navigating to an event detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => resultsResponse }),
    );
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <AssistantChat
        accessToken="access-token"
        onInvalidSession={() => undefined}
        open
        onOpenChange={onOpenChange}
      />,
    );

    await user.type(screen.getByLabelText("Escribí tu consulta"), initialRequest.mensaje);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await user.click(await screen.findByRole("link", { name: "Ver detalle" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows a permission-specific message for forbidden requests", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...weekendClarification,
          conversacion_id: "conversation-1",
          opciones: [weekendClarification.opciones[1]],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ detail: "forbidden" }),
      }));
    const user = userEvent.setup();
    render(<AssistantChat onInvalidSession={() => undefined} open onOpenChange={() => undefined} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos este fin de semana");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await user.click(await screen.findByRole("button", { name: "El siguiente (18/12–20/12)" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Tu cuenta no tiene permisos para esta consulta.",
    );
  });

  it("renders a quota response and login link for visitors", async () => {
    const onOpenChange = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({
          estado: "cuota_agotada",
          mensaje: "Alcanzaste el límite diario.",
          opciones: [],
          eventos: [],
          reinicia_en: "2026-12-11T00:00:00-03:00",
        }),
      }),
    );
    const user = userEvent.setup();
    render(<AssistantChat onInvalidSession={() => undefined} open onOpenChange={onOpenChange} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos en Rosario");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Alcanzaste el límite diario.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Iniciar sesión" }).getAttribute("href")).toBe(
      "#acceso",
    );
    await user.click(screen.getByRole("link", { name: "Iniciar sesión" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("clears a visitor conversation when authentication changes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...weekendClarification,
          opciones: [weekendClarification.opciones[1]],
        }),
      }),
    );
    const user = userEvent.setup();
    const props = {
      onInvalidSession: () => undefined,
      open: true,
      onOpenChange: () => undefined,
    };
    const view = render(<AssistantChat {...props} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos este fin de semana");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("button", { name: "El siguiente (18/12–20/12)" })).toBeTruthy();

    view.rerender(<AssistantChat {...props} accessToken="authenticated-token" />);

    expect(screen.queryByRole("button", { name: "El siguiente (18/12–20/12)" })).toBeNull();
    expect(screen.getByText("Hola. Te ayudo a encontrar eventos en el catálogo de Ticket+."))
      .toBeTruthy();
  });

  it("shows a permission-specific message for forbidden requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ detail: "forbidden" }),
      }),
    );
    const user = userEvent.setup();
    render(<AssistantChat onInvalidSession={() => undefined} open onOpenChange={() => undefined} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos en Rosario");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Tu cuenta no tiene permisos para esta consulta.",
    );
  });

  it("opens the assistant from the floating launcher", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Abrir asistente" }));

    expect(await screen.findByRole("dialog", { name: "Asistente Ticket+" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Encontrá tu próximo evento." })).toBeTruthy();
  });

  it("opens from #asistente without replacing the current page", async () => {
    window.history.replaceState({}, "", "/#asistente");
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole("dialog", { name: "Asistente Ticket+" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Encontrá tu próximo evento." })).toBeTruthy();
    expect(window.location.hash).toBe("#asistente");

    await user.click(screen.getByRole("dialog").querySelector("button.assistant-close")!);
    expect(window.location.hash).toBe("#catalogo");
  });

  it("closes the floating assistant with Escape without leaving the current page", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Abrir asistente" }));
    expect(await screen.findByRole("dialog", { name: "Asistente Ticket+" })).toBeTruthy();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Encontrá tu próximo evento." })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Abrir asistente" }));
    expect(window.location.hash).toBe("");
  });

  it("clears an authenticated session when the assistant returns 401", async () => {
    const onInvalidSession = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "invalid credentials" }),
      }),
    );
    const user = userEvent.setup();
    render(<AssistantChat accessToken="expired-token" onInvalidSession={onInvalidSession} open onOpenChange={() => undefined} />);

    await user.type(screen.getByLabelText("Escribí tu consulta"), "Eventos en Rosario");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(onInvalidSession).toHaveBeenCalledOnce();
    expect((await screen.findByRole("alert")).textContent).toContain("La sesión venció");
  });
});
