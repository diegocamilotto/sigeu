import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../api";
import { useAuth } from "../auth";
import { Alert } from "../components/Alert";
import { Modal } from "../components/Modal";
import type { Category, Item, Reservation, ReservationType } from "../types";
import { formatDateBR, formatTime, todayISO, weekdayBR } from "../utils";

export function AgendaPage() {
  const { user, debugMode } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [types, setTypes] = useState<ReservationType[]>([]);
  const [items, setItems] = useState<Item[]>([]);

  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [itemId, setItemId] = useState<number | "">("");
  const [typeId, setTypeId] = useState<number | "">("");
  const [userQuery, setUserQuery] = useState("");
  const [userFilter, setUserFilter] = useState("");

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [itemsError, setItemsError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [success, setSuccess] = useState("");
  const [markingId, setMarkingId] = useState<number | null>(null);

  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [showBatchCancelModal, setShowBatchCancelModal] = useState(false);
  const [batchCancelReason, setBatchCancelReason] = useState("");
  const [batchCancelError, setBatchCancelError] = useState("");
  // Âncora do shift+click: índice clicado e se a ação foi selecionar ou desmarcar.
  const selectionAnchor = useRef<{ index: number; mode: "select" | "deselect" } | null>(null);

  useEffect(() => {
    let active = true;

    Promise.all([api.categories(), api.reservationTypes()])
      .then(([categoryList, typeList]) => {
        if (active) {
          setCategories(categoryList);
          setTypes(typeList);
        }
      })
      .catch((caught) => {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : "Não foi possível carregar os filtros.");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setItemId("");
    setItems([]);
    setItemsError("");

    if (!categoryId) {
      return;
    }

    let active = true;

    api
      .items({ categoryId: Number(categoryId) })
      .then((list) => {
        if (active) {
          setItems(list);
        }
      })
      .catch((caught) => {
        if (active) {
          setItemsError(caught instanceof ApiError ? caught.message : "Não foi possível carregar os recursos.");
        }
      });

    return () => {
      active = false;
    };
  }, [categoryId]);

  useEffect(() => {
    selectionAnchor.current = null;
  }, [reloadKey, fromDate, toDate, startTime, endTime, categoryId, itemId, typeId, userFilter]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setUserFilter(userQuery.trim());
    }, 350);
    return () => window.clearTimeout(handle);
  }, [userQuery]);

  useEffect(() => {
    if (toDate < fromDate) {
      setReservations([]);
      setLoading(false);
      setError("A data final não pode ser anterior à data inicial.");
      return;
    }
    if (endTime <= startTime) {
      setReservations([]);
      setLoading(false);
      setError("A hora final deve ser maior que a hora inicial.");
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    api
      .agenda({
        from: fromDate,
        to: toDate,
        start: startTime,
        end: endTime,
        categoryId: categoryId || undefined,
        itemId: itemId || undefined,
        typeId: typeId || undefined,
        user: userFilter || undefined,
      })
      .then((list) => {
        if (active) {
          setReservations(list);
        }
      })
      .catch((caught) => {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : "Não foi possível carregar a agenda.");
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
  }, [fromDate, toDate, startTime, endTime, categoryId, itemId, typeId, userFilter, reloadKey]);

  const canCancel = (reservation: Reservation) => {
    if (!user) return false;
    if (reservation.status === "C") return false;
    if (user.admin) return true;
    return reservation.usuarioId === user.idPessoa || reservation.pessoaId === user.idPessoa;
  };

  const canMarkPending = (reservation: Reservation) => {
    return !!user?.admin && !!debugMode && reservation.status !== "P";
  };

  const selectedIds = Object.keys(selected)
    .filter((id) => selected[Number(id)])
    .map((id) => Number(id));
  const selectedCount = selectedIds.length;

  const toggleSelected = (id: number, shiftKey = false) => {
    const index = reservations.findIndex((r) => r.idReserva === id);
    if (index === -1) return;

    // Clique simples em um item já selecionado define "desmarcar" como ação da âncora.
    const mode: "select" | "deselect" = selected[id] ? "deselect" : "select";
    const anchor = selectionAnchor.current;

    setSelected((prev) => {
      const next = { ...prev };
      if (shiftKey && anchor) {
        const start = Math.min(anchor.index, index);
        const end = Math.max(anchor.index, index);
        for (let i = start; i <= end; i++) {
          const reservation = reservations[i];
          if (!canCancel(reservation)) continue;
          const rid = reservation.idReserva;
          if (anchor.mode === "deselect") {
            delete next[rid];
          } else {
            next[rid] = true;
          }
        }
      } else {
        // Sem âncora (primeiro clique) ou clique simples: alterna o item e cria a âncora.
        if (next[id]) {
          delete next[id];
        } else {
          next[id] = true;
        }
      }
      return next;
    });

    // O shift+click mantém a âncora original (comportamento padrão de seleção por intervalo).
    if (!shiftKey || !anchor) {
      selectionAnchor.current = { index, mode };
    }
  };

  const markPending = async (reservation: Reservation) => {
    setMarkingId(reservation.idReserva);
    setError("");
    setSuccess("");
    try {
      await api.markReservationPending(reservation.idReserva);
      setSuccess(`Reserva de ${reservation.itemNome || "recurso"} marcada como pendente.`);
      setSelected((prev) => {
        const next = { ...prev };
        delete next[reservation.idReserva];
        return next;
      });
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Não foi possível alterar a reserva para pendente.");
    } finally {
      setMarkingId(null);
    }
  };

  const openCancel = (reservation: Reservation) => {
    setCancelTarget(reservation);
    setCancelReason("");
    setCancelError("");
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    if (cancelReason.trim().length === 0) {
      setCancelError("Informe o motivo do cancelamento.");
      return;
    }
    setCancelling(true);
    setCancelError("");
    try {
      await api.cancelReservation(cancelTarget.idReserva, cancelReason.trim());
      setSuccess(`Reserva de ${cancelTarget.itemNome || "recurso"} cancelada com sucesso.`);
      setSelected((prev) => {
        const next = { ...prev };
        delete next[cancelTarget.idReserva];
        return next;
      });
      setCancelTarget(null);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setCancelError(caught instanceof ApiError ? caught.message : "Não foi possível cancelar a reserva.");
    } finally {
      setCancelling(false);
    }
  };

  const openBatchCancel = () => {
    if (selectedCount === 0) return;
    setBatchCancelReason("");
    setBatchCancelError("");
    setShowBatchCancelModal(true);
  };

  const confirmBatchCancel = async () => {
    if (batchCancelReason.trim().length === 0) {
      setBatchCancelError("Informe o motivo do cancelamento.");
      return;
    }
    setSavingBatch(true);
    setBatchCancelError("");
    setError("");
    setSuccess("");
    try {
      const result = await api.batchCancelReservations(selectedIds, batchCancelReason.trim());
      setSuccess(`${result.length} reserva${result.length === 1 ? "" : "s"} cancelada${result.length === 1 ? "" : "s"} com sucesso.`);
      setSelected({});
      setShowBatchCancelModal(false);
      setBatchCancelReason("");
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setBatchCancelError(caught instanceof ApiError ? caught.message : "Não foi possível cancelar as reservas selecionadas.");
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Agenda</span>
          <h1>Agenda de reservas</h1>
          <p className="page-description">
            {fromDate === toDate
              ? `${formatDateBR(fromDate)} · ${weekdayBR(fromDate)}`
              : `${formatDateBR(fromDate)} a ${formatDateBR(toDate)}`}
            {" · "}
            {startTime} - {endTime}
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

      <section className="card filter-bar filter-grid">
        <label className="field">
          <span>Data inicial</span>
          <input
            type="date"
            value={fromDate}
            onChange={(event) => {
              const value = event.target.value;
              setFromDate(value);
              if (toDate && value > toDate) {
                setToDate(value);
              }
            }}
          />
        </label>

        <label className="field">
          <span>Hora inicial</span>
          <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
        </label>

        <label className="field">
          <span>Data final</span>
          <input type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} />
        </label>

        <label className="field">
          <span>Hora final</span>
          <input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
        </label>

        <label className="field">
          <span>Categoria</span>
          <select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : "")}
          >
            <option value="">Todas</option>
            {categories.map((category) => (
              <option key={category.idCategoria} value={category.idCategoria}>
                {category.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Recurso</span>
          <select
            value={itemId}
            onChange={(event) => setItemId(event.target.value ? Number(event.target.value) : "")}
            disabled={!categoryId}
          >
            <option value="">{categoryId ? "Todos" : "Escolha a categoria"}</option>
            {items.map((item) => (
              <option key={item.idItemReserva} value={item.idItemReserva}>
                {item.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Tipo</span>
          <select
            value={typeId}
            onChange={(event) => setTypeId(event.target.value ? Number(event.target.value) : "")}
          >
            <option value="">Todos</option>
            {types.map((type) => (
              <option key={type.idTipoReserva} value={type.idTipoReserva}>
                {type.descricao}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Usuário</span>
          <input
            type="text"
            value={userQuery}
            onChange={(event) => setUserQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setUserQuery("");
                setUserFilter("");
              }
            }}
            placeholder="Nome do usuário"
          />
        </label>
      </section>

      {itemsError ? <Alert tone="warning">{itemsError}</Alert> : null}

      <section className="card table-card">
        <div className="card-header">
          <div>
            <h2>Agenda</h2>
            <p>
              {loading
                ? "Carregando..."
                : `${reservations.length} reserva${reservations.length === 1 ? "" : "s"} efetivada${
                    reservations.length === 1 ? "" : "s"
                  }`}
            </p>
          </div>
          {selectedCount > 0 ? (
            <button type="button" className="btn btn-danger" onClick={openBatchCancel} disabled={savingBatch || loading}>
              {savingBatch ? "Salvando..." : `Salvar (${selectedCount})`}
            </button>
          ) : null}
        </div>

        {loading ? (
          <p className="muted">Carregando agenda...</p>
        ) : reservations.length === 0 ? (
          <div className="empty-state">
            <p>Nenhuma reserva encontrada para os filtros selecionados.</p>
            <Link to="/reservas/nova" className="btn btn-outline btn-sm">
              Fazer uma reserva
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th aria-label="Selecionar" />
                  <th>Data / horário</th>
                  <th className="col-resource">Recurso</th>
                  <th>Categoria</th>
                  <th>Tipo / finalidade</th>
                  <th>Usuário</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {reservations.map((reservation) => {
                  const isSelected = !!selected[reservation.idReserva];
                  const busy = cancelling || savingBatch || markingId === reservation.idReserva;
                  return (
                  <tr key={reservation.idReserva}>
                    <td className="cell-select">
                      {canCancel(reservation) ? (
                        <button
                          type="button"
                          className={`toggle-btn toggle-reject${isSelected ? " is-active" : ""}`}
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSelected(reservation.idReserva, e.shiftKey);
                          }}
                          disabled={busy}
                          title="Selecionar para cancelar"
                          aria-label="Selecionar para cancelar"
                        >
                          ✕
                        </button>
                      ) : null}
                    </td>
                    <td className="nowrap">
                      <strong>{formatDateBR(reservation.data)}</strong>
                      <small>{formatTime(reservation.horaInicio)} - {formatTime(reservation.horaFim)}</small>
                    </td>
                    <td className="col-resource">
                      <strong
                        className="badge resource-badge"
                        style={reservation.cor ? { backgroundColor: reservation.cor, borderColor: reservation.cor } : undefined}
                      >
                        {reservation.itemNome || "Recurso"}
                      </strong>
                      <small className="cell-clamp" style={{ paddingLeft: "9px" }}>{reservation.itemRotulo || ""}</small>
                    </td>
                    <td>{reservation.categoriaNome || "—"}</td>
                    <td>
                      <strong>{reservation.tipoDescricao || reservation.rotulo || "—"}</strong>
                      <small className="cell-clamp">{reservation.motivo || ""}</small>
                    </td>
                    <td>{reservation.nomeUsuario || reservation.usuarioNome || "—"}</td>
                    <td className="cell-actions">
                      <div className="action-stack">
                        {canCancel(reservation) ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => openCancel(reservation)}
                            disabled={busy}
                          >
                            Cancelar
                          </button>
                        ) : null}
                        {canMarkPending(reservation) ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => markPending(reservation)}
                            disabled={markingId === reservation.idReserva || savingBatch}
                            title="Modo debug: voltar reserva para pendente"
                          >
                            {markingId === reservation.idReserva ? "Alterando..." : "Marcar como pendente"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  );
                })}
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

      {showBatchCancelModal ? (
        <Modal
          title="Cancelar reservas selecionadas"
          onClose={() => (savingBatch ? undefined : setShowBatchCancelModal(false))}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowBatchCancelModal(false)}
                disabled={savingBatch}
              >
                Voltar
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmBatchCancel} disabled={savingBatch}>
                {savingBatch ? "Salvando..." : "Confirmar cancelamento"}
              </button>
            </>
          }
        >
          <p>
            Confirma o cancelamento das reservas selecionadas?
            {selectedCount > 0 ? ` (${selectedCount} selecionada${selectedCount === 1 ? "" : "s"})` : ""}
          </p>

          {batchCancelError ? <Alert tone="error">{batchCancelError}</Alert> : null}

          <label className="field">
            <span>Motivo do cancelamento</span>
            <textarea
              rows={3}
              value={batchCancelReason}
              onChange={(event) => setBatchCancelReason(event.target.value)}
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
