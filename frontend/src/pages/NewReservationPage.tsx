import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../api";
import { useAuth } from "../auth";
import { Alert } from "../components/Alert";
import { StatusBadge } from "../components/StatusBadge";
import type { Category, Item, Person, Reservation, ReservationType } from "../types";
import { addDaysISO, formatDateBR, formatTime, todayISO, weekdayBR } from "../utils";

const MAX_NOTIFICATION_EMAILS_LENGTH = 256;

/** Aceita e-mails separados por espaço e/ou ponto e vírgula e grava sempre com ';'. */
function normalizeNotificationEmails(value: string): string {
  const seen = new Set<string>();
  const emails: string[] = [];

  for (const token of value.split(/[;\s]+/)) {
    const email = token.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    emails.push(email);
  }

  return emails.join(";");
}

export function NewReservationPage() {
  const { user } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [types, setTypes] = useState<ReservationType[]>([]);
  const [categoriesError, setCategoriesError] = useState("");

  const [categoryId, setCategoryId] = useState<number | "">("");
  const [date, setDate] = useState(todayISO());
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("09:00");

  const [items, setItems] = useState<Item[]>([]);
  const [itemId, setItemId] = useState<number | "">("");
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemsError, setItemsError] = useState("");
  const [availabilityVersion, setAvailabilityVersion] = useState(0);

  const [typeId, setTypeId] = useState<number | "">("");
  const [motivo, setMotivo] = useState("");
  const [email, setEmail] = useState(user?.email || "");

  const [repeat, setRepeat] = useState(false);
  const [repeatUntil, setRepeatUntil] = useState(addDaysISO(todayISO(), 60));

  const [peopleQuery, setPeopleQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState<Reservation[] | null>(null);

  useEffect(() => {
    if (formError || success) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [formError, success]);

  useEffect(() => {
    let active = true;

    Promise.all([api.categories(), api.reservationTypes()])
      .then(([categoryList, typeList]) => {
        if (!active) {
          return;
        }
        setCategories(categoryList);
        setTypes(typeList);
      })
      .catch((caught) => {
        if (active) {
          setCategoriesError(
            caught instanceof ApiError
              ? caught.message
              : "Não foi possível carregar categorias e tipos de reserva.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const invalidTime = Boolean(start && end && end <= start);

  useEffect(() => {
    setItemId("");
    setItems([]);
    setItemsError("");

    if (!categoryId || !date || !start || !end || invalidTime) {
      return;
    }

    let active = true;
    setLoadingItems(true);

    api
      .availability({ date, start, end, categoryId: Number(categoryId) })
      .then((available) => {
        if (active) {
          setItems(available);
        }
      })
      .catch((caught) => {
        if (active) {
          setItemsError(
            caught instanceof ApiError ? caught.message : "Não foi possível consultar a disponibilidade.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoadingItems(false);
        }
      });

    return () => {
      active = false;
    };
  }, [categoryId, date, start, end, invalidTime, availabilityVersion]);

  const selectedItem = useMemo(
    () => items.find((item) => item.idItemReserva === Number(itemId)) || null,
    [items, itemId],
  );

  useEffect(() => {
    if (selectedPerson) {
      return;
    }
    const query = peopleQuery.trim();
    if (query.length === 0) {
      setPeople([]);
      setSearchingPeople(false);
      return;
    }

    let active = true;
    setSearchingPeople(true);
    const handle = window.setTimeout(async () => {
      try {
        const found = await api.people(query);
        if (!active) return;
        setPeople(found);
      } catch (caught) {
        if (!active) return;
        setPeople([]);
        setFormError(caught instanceof ApiError ? caught.message : "Não foi possível buscar usuários.");
      } finally {
        if (active) {
          setSearchingPeople(false);
        }
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [peopleQuery, selectedPerson]);

  const choosePerson = (person: Person) => {
    setSelectedPerson(person);
    setPeople([]);
    setPeopleQuery(person.nomeCompleto);
    setEmail(person.email || "");
  };

  const clearPerson = () => {
    setSelectedPerson(null);
    setPeople([]);
    setPeopleQuery("");
    setSearchingPeople(false);
    setEmail(user?.email || "");
  };

  const clearFormFields = () => {
    setCategoryId("");
    setDate(todayISO());
    setStart("08:00");
    setEnd("09:00");
    setItems([]);
    setMotivo("");
    setItemId("");
    setTypeId("");
    setEmail(user?.email || "");
    setRepeat(false);
    setRepeatUntil(addDaysISO(todayISO(), 60));
    setPeopleQuery("");
    setPeople([]);
    setSelectedPerson(null);
    setSearchingPeople(false);
    setFormError("");
    setAvailabilityVersion((value) => value + 1);
  };

  const resetForm = () => {
    setSuccess(null);
    clearFormFields();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    setSuccess(null);

    if (!categoryId) {
      setFormError("Selecione a categoria do recurso.");
      return;
    }
    if (!itemId) {
      setFormError("Selecione o recurso disponível para o horário informado.");
      return;
    }
    if (!typeId) {
      setFormError("Selecione o tipo da reserva.");
      return;
    }
    if (invalidTime) {
      setFormError("O horário final deve ser maior que o horário inicial.");
      return;
    }
    if (motivo.trim().length === 0) {
      setFormError("Informe o motivo da reserva.");
      return;
    }
    const podeAlterarEmails = !!(user?.admin || user?.permiteAlterarEmailsNotificacao);
    if (podeAlterarEmails) {
      const emails = email
        .split(/[;\s]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      if (emails.length === 0 || emails.some((item) => !item.includes("@") || item.length < 5)) {
        setFormError(
          "Informe um ou mais endereços de e-mail válidos para notificação, separados por espaço ou ponto e vírgula.",
        );
        return;
      }
      if (normalizeNotificationEmails(email).length > MAX_NOTIFICATION_EMAILS_LENGTH) {
        setFormError(
          `Os e-mails de notificação devem ocupar no máximo ${MAX_NOTIFICATION_EMAILS_LENGTH} caracteres.`,
        );
        return;
      }
    }
    if (repeat) {
      if (!repeatUntil) {
        setFormError("Informe a data final da repetição.");
        return;
      }
      if (repeatUntil < date) {
        setFormError("A data final da repetição deve ser posterior à data inicial.");
        return;
      }
    }

    setBusy(true);

    try {
      const created = await api.createReservation({
        date,
        start,
        end,
        itemId: Number(itemId),
        typeId: Number(typeId),
        motivo: motivo.trim(),
        emailNotificacao: normalizeNotificationEmails(email) || undefined,
        userId: selectedPerson ? selectedPerson.idPessoa : undefined,
        repeat: repeat ? "WEEKLY" : undefined,
        repeatUntil: repeat ? repeatUntil : undefined,
      });

      setSuccess(created);
      clearFormFields();
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : "Não foi possível gravar a reserva.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Reservas</span>
          <h1>Nova reserva</h1>
          <p className="page-description">
            Escolha a categoria, a data e o horário para consultar os recursos disponíveis.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/reservas/minhas" className="btn btn-outline">
            Minhas reservas
          </Link>
        </div>
      </header>

      {success ? (
        <section className="card success-card" aria-live="polite">
          <div className="success-icon">✓</div>
          <div>
            <h2>
              {success.length === 1
                ? "Reserva registrada com sucesso"
                : `${success.length} reservas registradas com sucesso`}
            </h2>
            <p>
              {success.some((reservation) => reservation.status === "P")
                ? "Algumas reservas ficaram pendentes de autorização. Você receberá uma confirmação por e-mail."
                : "A reserva foi confirmada. Consulte os detalhes em Minhas reservas."}
            </p>
          </div>
          <div className="success-actions">
            <Link to="/reservas/minhas" className="btn btn-primary btn-sm">
              Ver minhas reservas
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              Fazer outra reserva
            </button>
          </div>
          <ul className="success-list">
            {success.map((reservation) => (
              <li key={reservation.idReserva}>
                <span>
                  {formatDateBR(reservation.data)} · {formatTime(reservation.horaInicio)} às{" "}
                  {formatTime(reservation.horaFim)} · {reservation.itemNome}
                </span>
                <StatusBadge reservation={reservation} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {categoriesError ? (
        <Alert tone="error" onClose={() => setCategoriesError("")}>
          {categoriesError}
        </Alert>
      ) : null}

      {formError ? (
        <Alert tone="error" onClose={() => setFormError("")}>
          {formError}
        </Alert>
      ) : null}

      <form className="card form-card" onSubmit={handleSubmit}>
        <section className="form-section">
          <div className="section-heading">
            <h2>Quando e onde</h2>
            <p>Selecione a categoria e o intervalo desejado.</p>
          </div>

          <div className="form-grid form-grid-4">
            <label className="field">
              <span>Categoria</span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : "")}
                required
              >
                <option value="">Selecione...</option>
                {categories.map((category) => (
                  <option key={category.idCategoria} value={category.idCategoria}>
                    {category.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Data</span>
              <input
                type="date"
                value={date}
                min={todayISO()}
                onChange={(event) => setDate(event.target.value)}
                required
              />
              {date ? <small>{weekdayBR(date)}</small> : null}
            </label>

            <label className="field">
              <span>Início</span>
              <input
                type="time"
                value={start}
                step={60}
                onChange={(event) => {
                  const value = event.target.value;
                  setStart(value);
                  if (value && end && value > end) {
                    setEnd(value);
                  }
                }}
                required
              />
            </label>

            <label className="field">
              <span>Fim</span>
              <input type="time" value={end} step={60} onChange={(event) => setEnd(event.target.value)} required />
              {invalidTime ? <small className="field-error">O fim deve ser maior que o início.</small> : null}
            </label>
          </div>

          <div className="availability-box">
            <div className="availability-heading">
              <span className="field-label">Recurso disponível</span>
              {loadingItems ? <span className="muted">Consultando disponibilidade...</span> : null}
            </div>

            <select
              value={itemId}
              onChange={(event) => setItemId(event.target.value ? Number(event.target.value) : "")}
              disabled={!categoryId || loadingItems || items.length === 0}
              required
            >
              <option value="">
                {!categoryId
                  ? "Selecione primeiro a categoria"
                  : loadingItems
                    ? "Carregando recursos..."
                    : items.length === 0
                      ? "Nenhum recurso disponível neste horário"
                      : "Selecione o recurso..."}
              </option>
              {items.map((item) => (
                <option key={item.idItemReserva} value={item.idItemReserva}>
                  {item.nome}
                  {item.rotulo && item.rotulo !== item.nome ? ` — ${item.rotulo}` : ""}
                </option>
              ))}
            </select>

            {itemsError ? <p className="field-error">{itemsError}</p> : null}
            {selectedItem ? (
              <p className="field-hint">
                {selectedItem.patrimonio && selectedItem.patrimonio !== "N/A"
                  ? `Patrimônio: ${selectedItem.patrimonio}. `
                  : ""}
                {selectedItem.numeroHorasAntecedencia && selectedItem.numeroHorasAntecedencia > 0
                  ? `Antecedência mínima de ${selectedItem.numeroHorasAntecedencia} horas. `
                  : ""}
                {selectedItem.validaPeriodoLetivo ? "Reserva sujeita ao calendário acadêmico." : ""}
              </p>
            ) : null}
          </div>
        </section>

        <section className="form-section">
          <div className="section-heading">
            <h2>Detalhes da reserva</h2>
            <p>Informe o tipo e a finalidade. Esses dados aparecem na agenda.</p>
          </div>

          <div className="form-grid form-grid-2">
            <label className="field">
              <span>Tipo de reserva</span>
              <select
                value={typeId}
                onChange={(event) => setTypeId(event.target.value ? Number(event.target.value) : "")}
                required
              >
                <option value="">Selecione...</option>
                {types.map((type) => (
                  <option key={type.idTipoReserva} value={type.idTipoReserva}>
                    {type.descricao}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>E-mail(s) para notificação</span>
              <input
                type="text"
                value={email}
                readOnly={!(user?.admin || user?.permiteAlterarEmailsNotificacao)}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@utfpr.edu.br; outro@utfpr.edu.br"
                required
              />
              {user?.admin || user?.permiteAlterarEmailsNotificacao ? (
                <small>Separe os e-mails por espaço ou ponto e vírgula.</small>
              ) : (
                <small>As notificações são enviadas para o e-mail da sua conta.</small>
              )}
            </label>
          </div>

          <label className="field">
            <span>Motivo / finalidade</span>
            <textarea
              rows={3}
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
              placeholder="Descreva o uso previsto do espaço ou equipamento."
              maxLength={500}
              required
            />
            <small>{motivo.length}/500 caracteres</small>
          </label>

          {user?.admin ? (
            <div className="admin-box">
              <div className="section-heading">
                <h3>Reservar para outro usuário</h3>
                <p>Opcional. Sem seleção, a reserva fica vinculada à sua conta.</p>
              </div>

              {selectedPerson ? (
                <div className="selected-person">
                  <div>
                    <strong>{selectedPerson.nomeCompleto}</strong>
                    <span>{selectedPerson.email}</span>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearPerson}>
                    Remover
                  </button>
                </div>
              ) : (
                <>
                  <div className="inline-search">
                    <input
                      type="text"
                      value={peopleQuery}
                      onChange={(event) => setPeopleQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          setPeopleQuery("");
                          setPeople([]);
                          setSearchingPeople(false);
                        }
                      }}
                      placeholder="Buscar por nome ou e-mail"
                    />
                    {searchingPeople ? <span className="muted">Buscando...</span> : null}
                  </div>

                  {people.length > 0 ? (
                    <ul className="people-results">
                      {people.map((person) => (
                        <li key={person.idPessoa}>
                          <button type="button" onClick={() => choosePerson(person)}>
                            <strong>{person.nomeCompleto}</strong>
                            <span>{person.email}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {user?.permiteReservaRecorrente ? (
            <div className="repeat-box">
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={repeat}
                  onChange={(event) => setRepeat(event.target.checked)}
                />
                <span>Repetir esta reserva semanalmente</span>
              </label>

              {repeat ? (
                <label className="field field-inline">
                  <span>Repetir até</span>
                  <input
                    type="date"
                    value={repeatUntil}
                    min={date}
                    onChange={(event) => setRepeatUntil(event.target.value)}
                    required
                  />
                  <small>A data limite deve estar dentro do calendário acadêmico vigente.</small>
                </label>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="form-actions">
          <Link to="/" className="btn btn-ghost">
            Cancelar
          </Link>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Gravando..." : "Confirmar reserva"}
          </button>
        </div>
      </form>
    </div>
  );
}
