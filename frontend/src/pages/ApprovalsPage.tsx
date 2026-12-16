import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import { Alert } from "../components/Alert";
import { Modal } from "../components/Modal";
import { StatusBadge } from "../components/StatusBadge";
import type { Reservation } from "../types";
import { formatDateBR, formatTime, weekdayBR } from "../utils";

type Decision = "approve" | "reject";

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

  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [showBatchRejectModal, setShowBatchRejectModal] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState("");
  const [batchRejectError, setBatchRejectError] = useState("");
  // Âncora do shift+click: guarda o índice clicado, se a ação foi selecionar ou desmarcar
  // e qual decisão estava ativa. O modo da âncora define o que o intervalo receberá.
  const selectionAnchor = useRef<{ index: number; mode: "select" | "deselect"; decision: Decision } | null>(null);

  useEffect(() => {
    selectionAnchor.current = null;
  }, [reloadKey]);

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

  const selectedEntries = Object.entries(decisions).map(([id, decision]) => ({
    id: Number(id),
    decision,
  }));
  const selectedCount = selectedEntries.length;
  const hasRejectSelected = selectedEntries.some((entry) => entry.decision === "reject");

  const toggleDecision = (id: number, decision: Decision, shiftKey = false) => {
    const index = reservations.findIndex((r) => r.idReserva === id);
    if (index === -1) return;

    // A ação do clique simples (que define a âncora) é desmarcar quando o item
    // já está com esta decisão; caso contrário, é selecionar.
    const mode: "select" | "deselect" = decisions[id] === decision ? "deselect" : "select";
    const anchor = selectionAnchor.current;

    setDecisions((prev) => {
      const next = { ...prev };
      if (shiftKey && anchor) {
        const start = Math.min(anchor.index, index);
        const end = Math.max(anchor.index, index);
        for (let i = start; i <= end; i++) {
          const rid = reservations[i].idReserva;
          if (anchor.mode === "deselect") {
            delete next[rid];
          } else {
            next[rid] = decision;
          }
        }
      } else {
        // Sem âncora (primeiro clique) ou clique simples: alterna o item e cria a âncora.
        if (next[id] === decision) {
          delete next[id];
        } else {
          next[id] = decision;
        }
      }
      return next;
    });

    // O shift+click mantém a âncora original (comportamento padrão de seleção por intervalo).
    if (!shiftKey || !anchor) {
      selectionAnchor.current = { index, mode, decision };
    }
  };

  const executeBatch = async (entries: { id: number; decision: Decision }[], reason: string) => {
    setSavingBatch(true);
    setError("");
    setSuccess("");

    try {
      const result = await api.batchReservationDecision(
        entries.map((entry) => ({
          idReserva: entry.id,
          action: entry.decision === "approve" ? "APPROVE" : "REJECT",
        })),
        reason.trim() || undefined,
      );

      setSuccess(`${result.length} solicitaç${result.length === 1 ? "ão processada" : "ões processadas"} com sucesso.`);
      setDecisions({});
      setShowBatchRejectModal(false);
      setBatchRejectReason("");
      setBatchRejectError("");
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Não foi possível processar as solicitações selecionadas.");
    } finally {
      setSavingBatch(false);
    }
  };

  const saveBatch = async () => {
    if (selectedEntries.length === 0 || savingBatch) {
      return;
    }
    if (hasRejectSelected) {
      setBatchRejectReason("");
      setBatchRejectError("");
      setShowBatchRejectModal(true);
      return;
    }
    await executeBatch(selectedEntries, "");
  };

  const confirmBatchReject = async () => {
    if (batchRejectReason.trim().length === 0) {
      setBatchRejectError("Informe o motivo da recusa.");
      return;
    }
    await executeBatch(selectedEntries, batchRejectReason);
  };

  const approve = async (reservation: Reservation) => {
    setActionId(reservation.idReserva);
    setError("");
    setSuccess("");

    try {
      await api.approveReservation(reservation.idReserva);
      setSuccess(
        `Reserva de ${reservation.itemNome || "recurso"} em ${formatDateBR(reservation.data)} autorizada com sucesso.`,
      );
      setDecisions((prev) => {
        const next = { ...prev };
        delete next[reservation.idReserva];
        return next;
      });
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
      setDecisions((prev) => {
        const next = { ...prev };
        delete next[rejectTarget.idReserva];
        return next;
      });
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
            Analise as solicitações dos recursos em que você é responsável. A aprovação envia uma
            confirmação por e-mail.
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
          {selectedCount > 0 ? (
            <button
              type="button"
              className={`btn ${
                selectedEntries.every((entry) => entry.decision === "approve")
                  ? "btn-approve"
                  : selectedEntries.every((entry) => entry.decision === "reject")
                    ? "btn-danger"
                    : "btn-primary"
              }`}
              onClick={saveBatch}
              disabled={savingBatch || loading}
            >
              {savingBatch ? "Salvando..." : `Salvar (${selectedCount})`}
            </button>
          ) : null}
        </div>

        {loading ? (
          <p className="muted">Carregando solicitações...</p>
        ) : reservations.length === 0 ? (
          <div className="empty-state">
            <p>Não há reservas pendentes para você autorizar.</p>
          </div>
        ) : (
          <div className="approval-list">
            {reservations.map((reservation) => {
              const decision = decisions[reservation.idReserva];
              const busy = actionId === reservation.idReserva || savingBatch;
              return (
                <article key={reservation.idReserva} className="approval-card">
                  <div className="approval-select" aria-label="Seleção em lote">
                    <button
                      type="button"
                      className={`toggle-btn toggle-approve${decision === "approve" ? " is-active" : ""}`}
                      aria-pressed={decision === "approve"}
                      onClick={(e) => {
                        e.preventDefault();
                        toggleDecision(reservation.idReserva, "approve", e.shiftKey);
                      }}
                      disabled={busy}
                      title="Selecionar para autorizar"
                      aria-label="Autorizar"
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      className={`toggle-btn toggle-reject${decision === "reject" ? " is-active" : ""}`}
                      aria-pressed={decision === "reject"}
                      onClick={(e) => {
                        e.preventDefault();
                        toggleDecision(reservation.idReserva, "reject", e.shiftKey);
                      }}
                      disabled={busy}
                      title="Selecionar para recusar"
                      aria-label="Recusar"
                    >
                      ✕
                    </button>
                  </div>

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
                      className="btn btn-approve btn-sm"
                      onClick={() => approve(reservation)}
                      disabled={busy}
                    >
                      {actionId === reservation.idReserva ? "Autorizando..." : "Autorizar"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => openReject(reservation)}
                      disabled={busy}
                    >
                      Recusar
                    </button>
                  </div>
                </article>
              );
            })}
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

      {showBatchRejectModal ? (
        <Modal
          title="Recusar solicitações selecionadas"
          onClose={() => (savingBatch ? undefined : setShowBatchRejectModal(false))}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowBatchRejectModal(false)}
                disabled={savingBatch}
              >
                Voltar
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmBatchReject} disabled={savingBatch}>
                {savingBatch ? "Salvando..." : "Confirmar recusa"}
              </button>
            </>
          }
        >
          <p>
            Informe o motivo da recusa para as solicitações marcadas como <strong>Recusar</strong>.
            {selectedCount > 0 ? ` (${selectedCount} selecionada${selectedCount === 1 ? "" : "s"} no lote)` : ""}
          </p>

          {batchRejectError ? <Alert tone="error">{batchRejectError}</Alert> : null}

          <label className="field">
            <span>Motivo da recusa</span>
            <textarea
              rows={3}
              value={batchRejectReason}
              onChange={(event) => setBatchRejectReason(event.target.value)}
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
