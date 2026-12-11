import { useEffect, useState } from "react";
import { ApiError, api } from "../api";
import { Alert } from "../components/Alert";
import { Modal } from "../components/Modal";
import { StatusBadge } from "../components/StatusBadge";
import type { Reservation } from "../types";
import { formatDateBR, formatTime, weekdayBR } from "../utils";

export function ApprovalsPage() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [actionId, setActionId] = useState<number | null>(null);

  const [rejectTarget, setRejectTarget] = useState<Reservation | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    api
      .pendingReservations()
      .then((list) => {
        if (active) {
          setReservations(list);
        }
      })
      .catch((caught) => {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : "Não foi possível carregar as reservas pendentes.");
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
  }, [reloadKey]);

  const approve = async (reservation: Reservation) => {
    setActionId(reservation.idReserva);
    setError("");
    setSuccess("");

    try {
      await api.approveReservation(reservation.idReserva);
      setSuccess(
        `Reserva de ${reservation.itemNome || "recurso"} em ${formatDateBR(reservation.data)} autorizada com sucesso.`,
      );
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Não foi possível autorizar a reserva.");
    } finally {
      setActionId(null);
    }
  };

  const openReject = (reservation: Reservation) => {
    setRejectTarget(reservation);
    setRejectReason("");
    setRejectError("");
  };

  const confirmReject = async () => {
    if (!rejectTarget) {
      return;
    }
    if (rejectReason.trim().length === 0) {
      setRejectError("Informe o motivo da recusa.");
      return;
    }

    setRejecting(true);
    setRejectError("");

    try {
      await api.rejectReservation(rejectTarget.idReserva, rejectReason.trim());
      setSuccess(
        `Solicitação de ${rejectTarget.itemNome || "recurso"} em ${formatDateBR(
          rejectTarget.data,
        )} recusada.`,
      );
      setRejectTarget(null);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setRejectError(caught instanceof ApiError ? caught.message : "Não foi possível recusar a reserva.");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Autorizações</span>
          <h1>Reservas pendentes</h1>
          <p className="page-description">
            Analise as solicitações dos recursos em que você é responsável. A aprovação envia a confirmação
            por e-mail.
          </p>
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

      <section className="card table-card">
        <div className="card-header">
          <div>
            <h2>Solicitações aguardando análise</h2>
            <p>
              {loading
                ? "Carregando..."
                : `${reservations.length} solicitaç${reservations.length === 1 ? "ão" : "ões"} pendente${
                    reservations.length === 1 ? "" : "s"
                  }`}
            </p>
          </div>
        </div>

        {loading ? (
          <p className="muted">Carregando solicitações...</p>
        ) : reservations.length === 0 ? (
          <div className="empty-state">
            <p>Não há reservas pendentes de autorização para você.</p>
          </div>
        ) : (
          <div className="approval-list">
            {reservations.map((reservation) => (
              <article key={reservation.idReserva} className="approval-card">
                <div className="approval-when">
                  <strong>{formatDateBR(reservation.data)}</strong>
                  <span>{weekdayBR(reservation.data)}</span>
                  <span>
                    {formatTime(reservation.horaInicio)} – {formatTime(reservation.horaFim)}
                  </span>
                </div>

                <div className="approval-main">
                  <div className="approval-title">
                    <h3>{reservation.itemNome || "Recurso"}</h3>
                    <StatusBadge reservation={reservation} />
                  </div>
                  <p>
                    <strong>{reservation.tipoDescricao || reservation.rotulo || "Reserva"}</strong>
                    {reservation.motivo ? ` · ${reservation.motivo}` : ""}
                  </p>
                  <p className="muted">
                    Solicitante: {reservation.pessoaNome || reservation.nomeUsuario || "—"}
                    {reservation.usuarioNome && reservation.usuarioNome !== reservation.pessoaNome
                      ? ` · Usuário: ${reservation.usuarioNome}`
                      : ""}
                  </p>
                </div>

                <div className="approval-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => approve(reservation)}
                    disabled={actionId === reservation.idReserva}
                  >
                    {actionId === reservation.idReserva ? "Autorizando..." : "Autorizar"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => openReject(reservation)}
                    disabled={actionId === reservation.idReserva}
                  >
                    Recusar
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {rejectTarget ? (
        <Modal
          title="Recusar solicitação"
          onClose={() => (rejecting ? undefined : setRejectTarget(null))}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRejectTarget(null)}
                disabled={rejecting}
              >
                Voltar
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmReject} disabled={rejecting}>
                {rejecting ? "Recusando..." : "Confirmar recusa"}
              </button>
            </>
          }
        >
          <p>
            Recusar a reserva de <strong>{rejectTarget.itemNome}</strong> em{" "}
            <strong>{formatDateBR(rejectTarget.data)}</strong>, das {formatTime(rejectTarget.horaInicio)} às{" "}
            {formatTime(rejectTarget.horaFim)}?
          </p>

          {rejectError ? <Alert tone="error">{rejectError}</Alert> : null}

          <label className="field">
            <span>Motivo da recusa</span>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="Informe o motivo para registro e notificação ao solicitante."
              autoFocus
              required
            />
          </label>
        </Modal>
      ) : null}
    </div>
  );
}
