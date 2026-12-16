import type {
  ApiMessage,
  Category,
  CreateReservationRequest,
  Item,
  Period,
  Person,
  Reservation,
  ReservationType,
  User,
  Campus,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Permite que o contexto de autenticação reaja a uma sessão expirada.
 */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).length > 0) {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text.length > 0 ? `?${text}` : "";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      credentials: "include",
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.");
  }

  const text = await response.text();
  let body: unknown = null;

  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      unauthorizedHandler?.();
    }
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : `Não foi possível concluir a operação (HTTP ${response.status}).`;
    throw new ApiError(response.status, message);
  }

  return body as T;
}

export const api = {
  login(email: string, password: string): Promise<User> {
    return request<User>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  me(): Promise<User> {
    return request<User>("/auth/me");
  },

  config(): Promise<{ debugMode: boolean }> {
    return request<{ debugMode: boolean }>("/auth/config");
  },

  logout(): Promise<ApiMessage> {
    return request<ApiMessage>("/auth/logout", { method: "POST" });
  },

  campus(): Promise<Campus> {
    return request<Campus>("/catalog/campus");
  },

  categories(): Promise<Category[]> {
    return request<Category[]>("/catalog/categories");
  },

  items(params: { categoryId?: number; q?: string } = {}): Promise<Item[]> {
    return request<Item[]>(`/catalog/items${queryString(params)}`);
  },

  reservationTypes(): Promise<ReservationType[]> {
    return request<ReservationType[]>("/catalog/reservation-types");
  },

  periods(): Promise<Period[]> {
    return request<Period[]>("/catalog/periods");
  },

  people(q: string): Promise<Person[]> {
    return request<Person[]>(`/catalog/people${queryString({ q })}`);
  },

  availability(params: {
    date: string;
    start: string;
    end: string;
    categoryId: number;
    itemId?: number;
  }): Promise<Item[]> {
    return request<Item[]>(`/reservations/availability${queryString(params)}`);
  },

  createReservation(payload: CreateReservationRequest): Promise<Reservation[]> {
    return request<Reservation[]>("/reservations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  myReservations(from?: string, to?: string): Promise<Reservation[]> {
    return request<Reservation[]>(`/reservations/mine${queryString({ from, to })}`);
  },

  agenda(params: {
    date?: string;
    from?: string;
    to?: string;
    start?: string;
    end?: string;
    categoryId?: number;
    itemId?: number;
    typeId?: number;
    user?: string;
  }): Promise<Reservation[]> {
    return request<Reservation[]>(`/reservations/agenda${queryString(params)}`);
  },

  cancelReservation(id: number, motivo: string): Promise<Reservation> {
    return request<Reservation>(`/reservations/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },

  pendingReservations(): Promise<Reservation[]> {
    return request<Reservation[]>("/reservations/pending");
  },

  approveReservation(id: number): Promise<Reservation> {
    return request<Reservation>(`/reservations/${id}/approve`, { method: "POST" });
  },

  rejectReservation(id: number, motivo: string): Promise<Reservation> {
    return request<Reservation>(`/reservations/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },

  batchReservationDecision(
    decisions: { idReserva: number; action: "APPROVE" | "REJECT"; motivo?: string }[],
    motivo?: string,
  ): Promise<Reservation[]> {
    return request<Reservation[]>(`/reservations/batch-decision`, {
      method: "POST",
      body: JSON.stringify({ decisions, motivo }),
    });
  },

  markReservationPending(id: number): Promise<Reservation> {
    return request<Reservation>(`/reservations/${id}/pendente`, { method: "POST" });
  },

  batchCancelReservations(ids: number[], motivo: string): Promise<Reservation[]> {
    return request<Reservation[]>(`/reservations/batch-cancel`, {
      method: "POST",
      body: JSON.stringify({ ids, motivo }),
    });
  },
};
