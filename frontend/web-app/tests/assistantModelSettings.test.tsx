import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AssistantModelSettings from "../src/features/account/AssistantModelSettings";

const available = {
  modelos: ["llama3.2:latest", "qwen2.5:3b"],
  modelo_predeterminado: "qwen2.5:3b",
  modelo_seleccionado: null,
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("refreshes an empty model list after installation", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...available, modelos: [] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => available }));
  const user = userEvent.setup();
  render(<AssistantModelSettings accountId="1" token="token" onInvalidSession={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Actualizar modelos" }));
  expect(await screen.findByRole("option", { name: "llama3.2:latest" })).toBeTruthy();
});

it("refreshes the model list after a model is removed during saving", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => available })
    .mockResolvedValueOnce({ ok: false, status: 422 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...available, modelos: ["qwen2.5:3b"] }) }));
  const user = userEvent.setup();
  render(<AssistantModelSettings accountId="1" token="token" onInvalidSession={vi.fn()} />);
  await user.selectOptions(await screen.findByLabelText("Modelo local"), "llama3.2:latest");
  await user.click(screen.getByRole("button", { name: "Guardar modelo" }));
  expect((await screen.findByRole("alert")).textContent).toContain("ya no está instalado");
  await user.click(screen.getByRole("button", { name: "Actualizar modelos" }));
  expect(await screen.findByRole("option", { name: "qwen2.5:3b" })).toBeTruthy();
  expect(screen.queryByRole("option", { name: "llama3.2:latest" })).toBeNull();
});
