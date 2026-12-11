import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../api";
import { Alert } from "../components/Alert";
import { Modal } from "../components/Modal";
import { StatusBadge } from "../components/StatusBadge";
import type { Reservation } from "../types";
import { addDaysISO, firstDayOfMonthISO, formatDateBR, formatTime, todayISO, weekdayBR } from "../utils";

export function MyReservationsPage() {
  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(addDaysISO(todayISO(), 60));
  const [appliedRange, setAppliedRange] = useState({ from, to });

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    api
      .myReservations(appliedRange.from, appliedRange.to)
      .then((list) => {
        if (active) {
          setReservations(list);
        }
      })
      .catch((caught) => {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : "Não foi possível carregar suas reservas.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [appliedRange, reloadKey]);

  const applyRange = (event: FormEvent) => {
    event.preventDefault();
    setSuccess("");

    if (!from || !to) {
      setError("Informe as datas inicial e final.");
      return;
    }
    if (from > to) {
      setError("A data inicial não pode ser posterior à data final.");
      return;
    }

    setError("");
    setAppliedRange({ from, to });
  };

  const openCancel = (reservation: Reservation) => {
    setCancelTarget(reservation);
    setCancelReason("");
    setCancelError("");
  };

  const confirmCancel = async () => {
    if (!cancelTarget) {
      return;
    }
    if (cancelReason.trim().length === 0) {
      setCancelError("Informe o motivo do cancelamento.");
      return;
    }

    setCancelling(true);
    setCancelError("");

    try {
      await api.cancelReservation(cancelTarget.idReserva, cancelReason.trim());
      setSuccess(`Reserva de ${cancelTarget.itemNome || "recurso"} cancelada com sucesso.`);
      setCancelTarget(null);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setCancelError(caught instanceof ApiError ? caught.message : "Não foi possível cancelar a reserva.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Reservas</span>
          <h1>Minhas reservas</h1>
          <p className="page-description">
            Consulte as reservas em que você é o solicitante ou o usuário responsável.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/reservas/nova" className="btn btn-primary">
            Nova reserva
          </Link>
        </div>
      </header>

      {success ? (
        <Alert tone="success" onClose={() => setSuccess("")}>
          {success}
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error" onClose={() => setError("")}>
          {error}
        </Alert>
      ) : null}

      <form className="card filter-bar" onSubmit={applyRange}>
        <label className="field">
          <span>De</span>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
        </label>
        <label className="field">
          <span>Até</span>
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
        </label>
        <button type="submit" className="btn btn-outline">
          Consultar
        </button>
        <span className="muted filter-summary">
          {loading
            ? "Carregando..."
            : `${reservations.length} reserva${reservations.length === 1 ? "" : "s"} no período`}
        </span>
      </form>

      <section className="card table-card">
        {loading ? (
          <p className="muted">Carregando reservas...</p>
        ) : reservations.length === 0 ? (
          <div className="empty-state">
            <p>Nenhuma reserva encontrada no período informado.</p>
            <Link to="/reservas/nova" className="btn btn-outline btn-sm">
              Fazer uma reserva
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Horário</th>
                  <th>Recurso</th>
                  <th>Finalidade</th>
                  <th>Usuário</th>
                  <th>Status</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {reservations.map((reservation) => (
                  <tr key={reservation.idReserva}>
                    <td>
                      <strong>{formatDateBR(reservation.data)}</strong>
                      <small>{weekdayBR(reservation.data)}</small>
                    </td>
                    <td className="nowrap">
                      {formatTime(reservation.horaInicio)} – {formatTime(reservation.horaFim)}
                    </td>
                    <td>
                      <strong>{reservation.itemNome || "Recurso"}</strong>
                      <small>{reservation.categoriaNome || reservation.itemRotulo || ""}</small>
                    </td>
                    <td>
                      <strong>{reservation.tipoDescricao || reservation.rotulo || "—"}</strong>
                      <small className="cell-clamp">{reservation.motivo || ""}</small>
                    </td>
                    <td>{reservation.nomeUsuario || reservation.usuarioNome || "—"}</td>
                    <td>
                      <StatusBadge reservation={reservation} />
                      {reservation.motivoCancelamento ? (
                        <small className="cell-clamp">{reservation.motivoCancelamento}</small>
                      ) : null}
                    </td>
                    <td className="cell-actions">
                      {reservation.status === "E" || reservation.status === "P" ? (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => openCancel(reservation)}
                        >
                          Cancelar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {cancelTarget ? (
        <Modal
          title="Cancelar reserva"
          onClose={() => (cancelling ? undefined : setCancelTarget(null))}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
              >
                Voltar
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmCancel} disabled={cancelling}>
                {cancelling ? "Cancelando..." : "Confirmar cancelamento"}
              </button>
            </>
          }
        >
          <p>
            Cancelar a reserva de <strong>{cancelTarget.itemNome}</strong> em{" "}
            <strong>{formatDateBR(cancelTarget.data)}</strong>, das {formatTime(cancelTarget.horaInicio)} às{" "}
            {formatTime(cancelTarget.horaFim)}?
          </p>

          {cancelError ? <Alert tone="error">{cancelError}</Alert> : null}

          <label className="field">
            <span>Motivo do cancelamento</span>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Informe o motivo para registro e notificação."
              autoFocus
              required
            />
          </label>
        </Modal>
      ) : null}
    </div>
  );
}
