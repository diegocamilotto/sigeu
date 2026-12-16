import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { firstName, legacyUiUrl } from "../utils";

const NAV_ITEMS = [
  { to: "/", label: "Início", end: true },
  { to: "/reservas/nova", label: "Nova reserva" },
  { to: "/reservas/minhas", label: "Minhas reservas" },
  { to: "/agenda", label: "Agenda" },
  { to: "/autorizacoes", label: "Autorizações" },
];

export function Layout() {
  const { user, logout, debugMode } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const legacyUrl = legacyUiUrl();

  const handleLogout = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      setLeaving(false);
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className={`app-shell${debugMode ? " debug-mode" : ""}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand" aria-label="SIGEU - página inicial">
            <span className="brand-mark">S</span>
            <span className="brand-text">
              SIGEU <small>Reservas</small>
            </span>
          </NavLink>

          <nav className="main-nav" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="user-menu">
            <div className="user-meta">
              <strong>{firstName(user?.nomeCompleto)}</strong>
              <span>
                {user?.campus?.sigla ? `${user.campus.sigla} · ` : ""}
                {user?.admin ? "Administrador" : "Usuário"}
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout} disabled={leaving}>
              {leaving ? "Saindo..." : "Sair"}
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <footer className="app-footer">
        <span>
          Sistema Integrado de Gestão Universitária - SIGEU v{import.meta.env.VITE_APP_VERSION || "dev"}
          {user?.campus?.nome ? ` · ${user.campus.nome}` : ""}
        </span>
        {legacyUrl ? (
          <a href={legacyUrl} target="_blank" rel="noreferrer">
            Abrir interface antiga
          </a>
        ) : null}
      </footer>
    </div>
  );
}
