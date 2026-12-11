import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import AccountView from "./features/account/AccountView";
import CatalogView from "./features/catalog/CatalogView";
import EventDetailView from "./features/catalog/EventDetailView";
import AssistantChat from "./AssistantChat";
import { getAccount, IdentityError, register, type Account, type Role } from "./api/identity";
import {
  canonicalHash,
  isProtectedRoute,
  parseRoute,
  protectedRouteNotice,
} from "./session/routes";
import { SessionCoordinator, type CoordinatedSession } from "./session/sessionCoordinator";

export default function App() {
  const initialRoute = window.location.hash || "#catalogo";
  const [mode, setMode] = useState<"login" | "register">(() => {
    const initial = parseRoute(window.location.hash || "");
    return initial.kind === "acceso" ? initial.mode : "login";
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("cliente");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingReturnHash, setPendingReturnHash] = useState<string | null>(() => {
    const initial = parseRoute(window.location.hash || "");
    return isProtectedRoute(initial) ? canonicalHash(initial) : null;
  });
  const [pendingNotice, setPendingNotice] = useState<string>(() => {
    const initial = parseRoute(window.location.hash || "");
    return isProtectedRoute(initial) ? protectedRouteNotice(initial) : "";
  });
  const [session, setSession] = useState<CoordinatedSession | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [currentHash, setCurrentHash] = useState<string>(() => initialRoute === "#asistente" ? "#acceso" : initialRoute);
  const [restoring, setRestoring] = useState(true);
  const [assistantOpen, setAssistantOpen] = useState(initialRoute === "#asistente");
  const coordinator = useRef<SessionCoordinator | null>(null);
  const revision = useRef(0);
  const sessionRef = useRef<CoordinatedSession | null>(null);
  const restoringRef = useRef(true);
  const pendingReturnRef = useRef<string | null>(pendingReturnHash);
  const routeRef = useRef(initialRoute === "#asistente" ? "#acceso" : initialRoute);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    restoringRef.current = restoring;
  }, [restoring]);

  useEffect(() => {
    pendingReturnRef.current = pendingReturnHash;
  }, [pendingReturnHash]);

  const navigate = useCallback((hash: string) => {
    if (hash === "#asistente") {
      setAssistantOpen(true);
      return;
    }
    routeRef.current = hash;
    setCurrentHash(hash);
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
  }, []);

  const replaceRoute = useCallback((hash: string) => {
    routeRef.current = hash;
    setCurrentHash(hash);
    if (window.location.hash !== hash) {
      const nextUrl = `${window.location.pathname}${window.location.search}${hash}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }, []);

  const closeAssistant = useCallback(() => {
    setAssistantOpen(false);
    if (window.location.hash === "#asistente") {
      replaceRoute(routeRef.current);
    }
  }, [replaceRoute]);
  const invalidateSession = useCallback(() => {
    revision.current += 1;
    setSession(null);
    setAccount(null);
    setMessage("");
    setPendingNotice("");
    setError("La sesión no es válida. Inicie sesión nuevamente.");
    const activeRoute = parseRoute(window.location.hash || "");
    if (isProtectedRoute(activeRoute)) {
      setPendingReturnHash((current) => current ?? canonicalHash(activeRoute));
      setMode("login");
      replaceRoute("#acceso");
    }
  }, [replaceRoute]);

  useEffect(() => {
    let active = true;
    let instance: SessionCoordinator | undefined;
    const currentRevision = revision.current;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        instance = new SessionCoordinator(invalidateSession);
        coordinator.current = instance;
        return instance.restore();
      })
      .then((result) => {
        if (!active || revision.current !== currentRevision) return;
        if (result) {
          setSession(result);
          const activeRoute = parseRoute(window.location.hash || "");
          if (activeRoute.kind === "acceso") {
            const target = pendingReturnRef.current ?? "#cuenta";
            setPendingReturnHash(null);
            setPendingNotice("");
            replaceRoute(target);
          }
          return;
        }
        const activeRoute = parseRoute(window.location.hash || "");
        if (isProtectedRoute(activeRoute)) {
          setPendingReturnHash((current) => current ?? canonicalHash(activeRoute));
          setPendingNotice((current) => current || protectedRouteNotice(activeRoute));
          setMode("login");
          replaceRoute("#acceso");
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (!(cause instanceof IdentityError && cause.status === 401)) {
          setError("No se pudo restaurar la sesión. Inicie sesión nuevamente.");
        }
        const activeRoute = parseRoute(window.location.hash || "");
        if (isProtectedRoute(activeRoute)) {
          setPendingReturnHash((current) => current ?? canonicalHash(activeRoute));
          setPendingNotice((current) => current || protectedRouteNotice(activeRoute));
          setMode("login");
          replaceRoute("#acceso");
        }
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => {
      active = false;
      coordinator.current = null;
      instance?.close();
    };
  }, [invalidateSession, replaceRoute]);

  useEffect(() => {
    if (!session) return;
    const currentRevision = revision.current;
    const expiryTimer = window.setTimeout(
      invalidateSession,
      Math.max(0, session.expires_in * 1000),
    );
    if (session.expires_in <= 30) return () => window.clearTimeout(expiryTimer);
    const timer = window.setTimeout(() => {
      coordinator.current
        ?.restore(session.generation)
        .then((result) => {
          if (revision.current === currentRevision) setSession(result);
        })
        .catch(() => {
          if (revision.current === currentRevision) invalidateSession();
        });
    }, Math.max(0, session.expires_in * 1000 - 30000));
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(expiryTimer);
    };
  }, [session, invalidateSession]);

  useEffect(() => {
    const onHashChange = () => {
      const nextHash = window.location.hash || "";
      if (nextHash === "#asistente") {
        setAssistantOpen(true);
        replaceRoute(routeRef.current);
        return;
      }
      const parsed = parseRoute(nextHash);
      if (!restoringRef.current && !sessionRef.current && isProtectedRoute(parsed)) {
        setPendingReturnHash((current) => current ?? canonicalHash(parsed));
        setPendingNotice((current) => current || protectedRouteNotice(parsed));
        setMode("login");
        replaceRoute("#acceso");
        return;
      }
      if (!restoringRef.current && sessionRef.current && parsed.kind === "acceso") {
        const target = pendingReturnRef.current ?? "#cuenta";
        setPendingReturnHash(null);
        setPendingNotice("");
        replaceRoute(target);
        return;
      }
      if (parsed.kind !== "acceso") {
        setPendingReturnHash(null);
        setPendingNotice("");
      }
      setCurrentHash(nextHash);
      routeRef.current = nextHash || "#acceso";
      if (parsed.kind === "acceso") {
        setMode(parsed.mode);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [replaceRoute]);

  const route = parseRoute(currentHash);

  // Carga los roles de cuenta para el Navbar cuando el usuario navega fuera de #cuenta/#admin.
  useEffect(() => {
    if (!session || account !== null) return;
    if (route.kind === "cuenta" || route.kind === "admin") return;
    const controller = new AbortController();
    getAccount(session.access_token, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setAccount(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof IdentityError && cause.status === 401) {
          invalidateSession();
        }
      });
    return () => controller.abort();
  }, [session, account, route.kind, invalidateSession]);

  async function signOut() {
    if (!session || !coordinator.current) return;
    const current = session;
    revision.current += 1;
    setSession(null);
    setAccount(null);
    setPendingReturnHash(null);
    setPendingNotice("");
    setEmail("");
    setPassword("");
    setBusy(true);
    try {
      await coordinator.current.signOut(current.generation);
      setMessage("Sesión cerrada.");
      replaceRoute("#acceso");
    } catch {
      setError("No se pudo confirmar el cierre. Inicie sesión nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next: "login" | "register") {
    setMode(next);
    setPassword("");
    setError("");
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (
      !email.trim() ||
      !email.includes("@") ||
      !password ||
      (mode === "register" && password.length < 8)
    ) {
      setError(
        mode === "register"
          ? "Ingrese un email válido y una contraseña de al menos 8 caracteres."
          : "Ingrese un email válido y su contraseña.",
      );
      return;
    }
    setBusy(true);
    try {
      if (mode === "register") {
        await register(email, password, role);
        setPassword("");
        setMode("login");
        setMessage(
          role === "organizador"
            ? "Cuenta creada. El rol organizador está pendiente de habilitación. Inicie sesión para continuar."
            : "Cuenta creada. Inicie sesión para continuar.",
        );
      } else {
        if (!coordinator.current) throw new Error("Session coordination unavailable");
        const currentRevision = revision.current;
        const result = await coordinator.current.signIn(email, password);
        setPassword("");
        if (revision.current === currentRevision) {
          const target = pendingReturnHash ?? "#cuenta";
          setPendingReturnHash(null);
          setPendingNotice("");
          setSession(result);
          replaceRoute(target);
        }
      }
    } catch (cause) {
      if (cause instanceof IdentityError && cause.status === 409 && mode === "register") {
        setError("El email ya está registrado.");
      } else if (cause instanceof IdentityError && cause.status === 400) {
        setError("Revise los datos ingresados.");
      } else if (cause instanceof IdentityError && cause.status === 401 && mode === "login") {
        setError("No se pudo iniciar sesión con esas credenciales.");
      } else {
        setError("No se pudo contactar al servicio. Intente nuevamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  function handleNavigate(hash: string) {
    if (hash === "#asistente") {
      setAssistantOpen(true);
      return;
    }
    const targetRoute = parseRoute(hash);
    if (!session && isProtectedRoute(targetRoute)) {
      const target = canonicalHash(targetRoute);
      setPendingReturnHash(target);
      setPendingNotice(protectedRouteNotice(targetRoute));
      changeMode("login");
      if (window.location.hash === target) {
        replaceRoute("#acceso");
      } else {
        navigate("#acceso");
      }
      return;
    }
    if (!session && targetRoute.kind === "acceso") {
      setPendingReturnHash(null);
      setPendingNotice("");
      changeMode(targetRoute.mode);
    } else if (targetRoute.kind !== "acceso") {
      setPendingReturnHash(null);
      setPendingNotice("");
    }
    if (session && targetRoute.kind === "acceso") {
      navigate("#cuenta");
      return;
    }
    navigate(hash);
  }

  function handleRequireAuth(returnHash: string) {
    setPendingReturnHash(returnHash);
    setPendingNotice("Iniciá sesión como cliente para continuar con la compra.");
    changeMode("login");
    navigate("#acceso");
  }

  const isAccountLayout =
    route.kind === "acceso" || route.kind === "cuenta" || route.kind === "admin";
  const showRestoringState =
    restoring && (route.kind === "acceso" || isProtectedRoute(route));

  return (
    <div className="app-shell">
      <Navbar
        isAuthenticated={Boolean(session)}
        account={account}
        currentHash={canonicalHash(route)}
        onNavigate={handleNavigate}
      />

      {route.kind === "catalogo" && (
        <main className="page-content">
          <CatalogView onSelectEvento={(id) => navigate(`#eventos/${encodeURIComponent(id)}`)} />
        </main>
      )}

      {route.kind === "detalle" && (
        <main className="page-content">
          <EventDetailView
            eventoId={route.eventoId}
            isAuthenticated={Boolean(session)}
            onBack={() => navigate("#catalogo")}
            onRequireAuth={handleRequireAuth}
          />
        </main>
      )}

      {route.kind === "section" && (
        <main className="page-content">
          {showRestoringState ? (
            <div className="panel">
              <div className="state" role="status">
                Restaurando sesión...
              </div>
            </div>
          ) : (
            <section className="panel section-placeholder" aria-label={route.title}>
              <a className="button-link back-link" href="#catalogo" onClick={() => navigate("#catalogo")}>
                ← Volver a eventos
              </a>
              <p className="eyebrow">{route.eyebrow}</p>
              <h1>{route.title}</h1>
              <p className="lead">{route.description}</p>
              <div className="role-actions">
                <a className="button button-primary" href="#catalogo" onClick={() => navigate("#catalogo")}>
                  Explorar catálogo
                </a>
                {session && (
                  <a className="button button-secondary" href="#cuenta" onClick={() => navigate("#cuenta")}>
                    Ir a mi cuenta
                  </a>
                )}
              </div>
            </section>
          )}
        </main>
      )}

      {isAccountLayout && (
        <main className="page-layout">
          <aside className="intro">
            <span className="intro-line" aria-hidden="true" />
            <h1>{session ? "Tu cuenta, en un solo lugar." : "Tu cuenta empieza acá."}</h1>
            <p>
              {session
                ? "Consultá tus datos y administrá los roles asociados a tu cuenta."
                : "Ingresá para consultar tu cuenta y administrar tus roles."}
            </p>
            <div className="intro-note">
              <strong>Acceso y cuenta</strong>
              <span>Tu información y permisos disponibles, cuando los necesites.</span>
            </div>
          </aside>
          <section className="panel" aria-label="Acceso y cuenta">
            {showRestoringState ? (
              <div className="state" role="status">
                Restaurando sesión...
              </div>
            ) : session ? (
              <>
                <AccountView
                  token={session.access_token}
                  onInvalidSession={invalidateSession}
                  onAccountChange={setAccount}
                />
                <div className="panel-footer">
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => void signOut()}
                  >
                    Cerrar sesión
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="panel-heading">
                  <h2>{mode === "login" ? "Iniciar sesión" : "Crear cuenta"}</h2>
                  <p>
                    {mode === "login"
                      ? "Ingresá tus datos para continuar."
                      : "Completá tus datos para comenzar."}
                  </p>
                </div>
                {pendingNotice && !error && !message && (
                  <p className="notice" role="status">
                    {pendingNotice}
                  </p>
                )}
                {message && (
                  <p className="notice notice-success" role="status">
                    {message}
                  </p>
                )}
                {error && (
                  <p className="notice notice-error" role="alert">
                    {error}
                  </p>
                )}
                <form className="form" onSubmit={submit} noValidate>
                  <label className="field">
                    Email{" "}
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      autoComplete="email"
                      required
                    />
                  </label>
                  <div className="field">
                    <label htmlFor="password">Contraseña</label>
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      aria-describedby={mode === "register" ? "password-hint" : undefined}
                      required
                    />
                    {mode === "register" && (
                      <span id="password-hint" className="field-hint">
                        Al menos 8 caracteres.
                      </span>
                    )}
                  </div>
                  {mode === "register" && (
                    <label className="field">
                      Tipo de cuenta{" "}
                      <select
                        value={role}
                        onChange={(event) => setRole(event.target.value as Role)}
                      >
                        <option value="cliente">Cliente</option>
                        <option value="organizador">Organizador</option>
                      </select>
                    </label>
                  )}
                  <button className="button button-primary" type="submit" disabled={busy}>
                    {busy ? "Procesando..." : mode === "login" ? "Ingresar" : "Registrarse"}
                  </button>
                </form>
                <div className="panel-footer">
                  <span>
                    {mode === "login" ? "¿Todavía no tenés cuenta?" : "¿Ya tenés cuenta?"}
                  </span>
                  <button
                    className="button-link"
                    type="button"
                    disabled={busy}
                    onClick={() => changeMode(mode === "login" ? "register" : "login")}
                  >
                    {mode === "login" ? "Crear cuenta" : "Volver al inicio de sesión"}
                  </button>
                </div>
              </>
            )}
          </section>
        </main>
      )}

      <Footer onNavigate={handleNavigate} />
      <AssistantChat
        accessToken={session?.access_token}
        onInvalidSession={invalidateSession}
        open={assistantOpen}
        onOpenChange={(open) => open ? setAssistantOpen(true) : closeAssistant()}
      />
    </div>
  );
}
