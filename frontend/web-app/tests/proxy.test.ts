// @vitest-environment node
import { createServer as createHttpServer, type Server as HttpServer } from "node:http";
import { afterEach, expect, it, vi } from "vitest";
import { createServer as createViteServer, type ViteDevServer } from "vite";

const upstreams: HttpServer[] = [];
let vite: ViteDevServer | undefined;

async function startUpstream(tag: string): Promise<string> {
  const server = createHttpServer((request, response) => {
    response.writeHead(200);
    response.end(`${tag}:${request.url}`);
  });
  upstreams.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Upstream address unavailable");
  return `http://127.0.0.1:${address.port}`;
}

afterEach(async () => {
  await vite?.close();
  while (upstreams.length > 0) {
    const server = upstreams.pop()!;
    if (server.listening) {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  }
  vite = undefined;
  vi.unstubAllEnvs();
});

it("proxies identity, events, purchases and assistant to configured targets without breaking Identity", async () => {
  const identityTarget = await startUpstream("identity");
  const eventsTarget = await startUpstream("events");
  const comprasTarget = await startUpstream("compras");
  vi.stubEnv("IDENTITY_PROXY_TARGET", identityTarget);
  vi.stubEnv("EVENTS_PROXY_TARGET", eventsTarget);
  vi.stubEnv("COMPRAS_PROXY_TARGET", comprasTarget);
  vi.stubEnv("ASSISTANT_PROXY_TARGET", "");
  vite = await createViteServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
  await vite.listen();
  const viteAddress = vite.httpServer?.address();
  if (!viteAddress || typeof viteAddress === "string") throw new Error("Vite address unavailable");

  const expectations: Array<[string, string]> = [
    ["/auth/me", "identity:/auth/me"],
    ["/admin/organizers", "identity:/admin/organizers"],
    ["/eventos/catalogo?ciudad=C%C3%B3rdoba", "events:/eventos/catalogo?ciudad=C%C3%B3rdoba"],
    ["/compras", "compras:/compras"],
    ["/asistente/mensajes", "compras:/asistente/mensajes"],
  ];
  for (const [path, expected] of expectations) {
    const response = await fetch(`http://127.0.0.1:${viteAddress.port}${path}`);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(expected);
  }
});

it("allows overriding the assistant proxy target independently", async () => {
  const identityTarget = await startUpstream("identity");
  const comprasTarget = await startUpstream("compras");
  const assistantTarget = await startUpstream("assistant");
  vi.stubEnv("IDENTITY_PROXY_TARGET", identityTarget);
  vi.stubEnv("COMPRAS_PROXY_TARGET", comprasTarget);
  vi.stubEnv("ASSISTANT_PROXY_TARGET", assistantTarget);
  vite = await createViteServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
  await vite.listen();
  const viteAddress = vite.httpServer?.address();
  if (!viteAddress || typeof viteAddress === "string") throw new Error("Vite address unavailable");

  const comprasResp = await fetch(`http://127.0.0.1:${viteAddress.port}/compras/preferencias`);
  const assistantResp = await fetch(`http://127.0.0.1:${viteAddress.port}/asistente/mensajes`);
  expect(await comprasResp.text()).toBe("compras:/compras/preferencias");
  expect(await assistantResp.text()).toBe("assistant:/asistente/mensajes");
});
