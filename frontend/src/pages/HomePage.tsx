import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Alert } from "../components/Alert";
import { StatusBadge } from "../components/StatusBadge";
import type { Reservation } from "../types";
import { firstName, formatDateBR, formatTime, greeting, todayISO, weekdayBR } from "../utils";

export function HomePage() {
  const { user } = useAuth();
  const [agenda, setAgenda] = useState<Reservation[]>([]);
  const [pending, setPending] = useState<Reservation[]>([]);
  const [mine, setMine] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const today = todayISO();

  useEffect(() => {
    let active = true;

    const load = async () => {
      const results = await Promise.allSettled([
        api.agenda({ date: today }),
        api.pendingReservations(),
        api.myReservations(),
      ]);

      if (!active) {
        return;
      }

      const failures: string[] = [];

      if (results[0].status === "fulfilled") {
        setAgenda(results[0].value);
      } else {
        failures.push("agenda do dia");
      }

      if (results[1].status === "fulfilled") {
        setPending(results[1].value);
      } else {
        failures.push("autorizações pendentes");
      }

      if (results[2].status === "fulfilled") {
        setMine(results[2].value);
      } else {
        failures.push("suas reservas");
      }

      if (failures.length > 0) {
        setError(`Não foi possível carregar: ${failures.join(", ")}.`);
      }

      setLoading(false);
    };

    load();

    return () => {
      active = false;
    };
  }, [today]);

  const upcoming = useMemo(() => {
    return mine
      .filter((reservation) => reservation.data >= today && reservation.status !== "C")
      .sort((a, b) => `${a.data} ${a.horaInicio}`.localeCompare(`${b.data} ${b.horaInicio}`))
      .slice(0, 5);
  }, [mine, today]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">{greeting()}</span>
          <h1>{user ? `${firstName(user.nomeCompleto)}, bem-vindo(a).` : "Bem-vindo(a)."}</h1>
          <p className="page-description">
            Acompanhe a agenda de {formatDateBR(today)}, {weekdayBR(today)}, e gerencie suas reservas.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/reservas/nova" className="btn btn-primary">
            Nova reserva
          </Link>
          <Link to="/agenda" className="btn btn-outline">
            Ver agenda
          </Link>
        </div>
      </header>

      {error ? (
        <Alert tone="error" onClose={() => setError("")}>
          {error}
        </Alert>
      ) : null}

      <section className="summary-grid" aria-label="Resumo">
        <Link to="/agenda" className="summary-card">
          <span className="summary-value">{loading ? "—" : agenda.length}</span>
          <span className="summary-label">Reservas efetivadas hoje</span>
        </Link>
        <Link to="/reservas/minhas" className="summary-card">
          <span className="summary-value">{loading ? "—" : mine.length}</span>
          <span className="summary-label">Reservas no período consultado</span>
        </Link>
        <Link to="/autorizacoes" className="summary-card summary-card-accent">
          <span className="summary-value">{loading ? "—" : pending.length}</span>
          <span className="summary-label">Autorizações pendentes</span>
        </Link>
      </section>

      <div className="content-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2>Agenda de hoje</h2>
              <p>{formatDateBR(today)} · {weekdayBR(today)}</p>
            </div>
            <Link to="/agenda" className="text-link">
              Abrir agenda
            </Link>
          </div>

          {loading ? (
            <p className="muted">Carregando agenda...</p>
          ) : agenda.length === 0 ? (
            <div className="empty-state">
              <p>Nenhuma reserva efetivada para hoje.</p>
              <Link to="/reservas/nova" className="btn btn-outline btn-sm">
                Fazer uma reserva
              </Link>
            </div>
          ) : (
            <ul className="timeline">
              {agenda.slice(0, 10).map((reservation) => (
                <li key={reservation.idReserva} className="timeline-item">
                  <div className="timeline-time">
                    <strong>{formatTime(reservation.horaInicio)}</strong>
                    <span>{formatTime(reservation.horaFim)}</span>
                  </div>
                  <div className="timeline-content">
                    <strong>{reservation.itemNome || "Recurso"}</strong>
                    <span>
                      {reservation.tipoDescricao || reservation.rotulo || "Reserva"}
                      {reservation.nomeUsuario ? ` · ${reservation.nomeUsuario}` : ""}
                    </span>
                  </div>
                  <StatusBadge reservation={reservation} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="card">
          <div className="card-header">
            <div>
              <h2>Próximas reservas</h2>
              <p>Suas reservas para os próximos dias</p>
            </div>
            <Link to="/reservas/minhas" className="text-link">
              Ver todas
            </Link>
          </div>

          {loading ? (
            <p className="muted">Carregando...</p>
          ) : upcoming.length === 0 ? (
            <div className="empty-state">
              <p>Você não possui reservas futuras no período consultado.</p>
            </div>
          ) : (
            <ul className="compact-list">
              {upcoming.map((reservation) => (
                <li key={reservation.idReserva}>
                  <div>
                    <strong>{reservation.itemNome || "Recurso"}</strong>
                    <span>
                      {formatDateBR(reservation.data)} · {formatTime(reservation.horaInicio)} às{" "}
                      {formatTime(reservation.horaFim)}
                    </span>
                  </div>
                  <StatusBadge reservation={reservation} />
                </li>
              ))}
            </ul>
          )}

          <div className="quick-actions">
            <Link to="/reservas/nova" className="quick-action">
              <strong>Nova reserva</strong>
              <span>Consultar disponibilidade e reservar</span>
            </Link>
            <Link to="/autorizacoes" className="quick-action">
              <strong>Autorizar reservas</strong>
              <span>Analisar solicitações pendentes</span>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
