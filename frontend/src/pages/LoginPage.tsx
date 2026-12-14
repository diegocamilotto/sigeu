import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { Alert } from "../components/Alert";
import { legacyUiUrl } from "../utils";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const legacyUrl = legacyUiUrl();

  const redirectParam = new URLSearchParams(location.search).get("redirect");
  const fromState = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const from = redirectParam && redirectParam.startsWith("/") ? redirectParam : fromState || "/";

  if (loading) {
    return (
      <div className="splash">
        <div className="splash-mark">S</div>
        <p>Carregando o SIGEU...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Não foi possível entrar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <section className="login-brand-panel" aria-hidden="true">
        <div className="login-brand-inner">
          <span className="login-logo">SIGEU</span>
          <h1>Reserve espaços e equipamentos da universidade.</h1>
          <p>
            Consulte a agenda, faça novas reservas, acompanhe seus pedidos e autorize solicitações
            pendentes em um só lugar.
          </p>
          <ul className="login-highlights">
            <li>Agenda por dia, categoria e recurso</li>
            <li>Reservas recorrentes para quem tem permissão</li>
            <li>Fluxo de autorização integrado</li>
          </ul>
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-card">
          <div className="login-form-heading">
            <span className="eyebrow">Acesso ao sistema</span>
            <h2>Entrar no SIGEU</h2>
            <p>Use suas credenciais institucionais para continuar.</p>
          </div>

          {error ? (
            <Alert tone="error" onClose={() => setError("")}>
              {error}
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} className="form-stack">
            <label className="field">
              <span>E-mail ou usuário</span>
              <input
                type="text"
                name="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@utfpr.edu.br"
                required
              />
            </label>

            <label className="field">
              <span>Senha</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sua senha"
                required
              />
            </label>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? "Entrando..." : "Entrar"}
            </button>
          </form>

          <p className="login-help">
            Problemas de acesso? Procure o administrador do sistema ou o DERDI do seu campus.
          </p>

          {legacyUrl ? (
            <p className="login-legacy">
              A interface anterior continua disponível.{" "}
              <a href={legacyUrl} target="_blank" rel="noreferrer">
                Abrir interface antiga
              </a>
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
