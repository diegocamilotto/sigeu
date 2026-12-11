import type { Reservation } from "../types";

const LABELS: Record<string, string> = {
  E: "Efetivada",
  P: "Pendente",
  C: "Cancelada",
};

export function StatusBadge({ reservation }: { reservation: Pick<Reservation, "status" | "statusDescricao"> }) {
  const status = reservation.status || "?";
  const label = reservation.statusDescricao || LABELS[status] || status;
  return <span className={`badge status-${status}`}>{label}</span>;
}
