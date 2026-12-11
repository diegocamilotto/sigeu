function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function firstDayOfMonthISO(reference: Date = new Date()): string {
  return `${reference.getFullYear()}-${pad(reference.getMonth() + 1)}-01`;
}

export function formatDateBR(value?: string | null): string {
  if (!value) {
    return "—";
  }
  const date = value.slice(0, 10);
  const parts = date.split("-");
  if (parts.length !== 3) {
    return value;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeBR(value?: string | null): string {
  if (!value) {
    return "—";
  }
  const date = formatDateBR(value);
  const time = value.length >= 16 ? value.slice(11, 16) : "";
  return time ? `${date} ${time}` : date;
}

export function formatTime(value?: string | null): string {
  if (!value) {
    return "—";
  }
  return value.slice(0, 5);
}

export function weekdayBR(iso: string): string {
  if (!iso) {
    return "";
  }
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(date);
}

export function periodRangeLabel(start?: string | null, end?: string | null): string {
  if (!start || !end) {
    return "";
  }
  return `${formatDateBR(start)} a ${formatDateBR(end)}`;
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return "Bom dia";
  }
  if (hour < 18) {
    return "Boa tarde";
  }
  return "Boa noite";
}

export function firstName(fullName?: string | null): string {
  if (!fullName) {
    return "";
  }
  return fullName.trim().split(/\s+/)[0] || "";
}

export function isPastDate(iso: string): boolean {
  return iso < todayISO();
}

/**
 * URL da interface JSF antiga. Em produção ela fica na mesma origem; no Vite
 * de desenvolvimento apontamos para o WildFly, que roda em outra porta.
 */
export function legacyUiUrl(): string {
  const configured = import.meta.env.VITE_LEGACY_URL as string | undefined;
  if (configured) {
    return configured;
  }
  return import.meta.env.DEV ? "http://localhost:8080/Login.xhtml" : "/Login.xhtml";
}

export function compareISO(a: string, b: string): number {
  return a.localeCompare(b);
}
