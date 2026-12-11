import type { ReactNode } from "react";

interface AlertProps {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
  onClose?: () => void;
}

export function Alert({ tone = "info", children, onClose }: AlertProps) {
  return (
    <div className={`alert alert-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <div className="alert-content">{children}</div>
      {onClose ? (
        <button type="button" className="alert-close" aria-label="Fechar aviso" onClick={onClose}>
          ×
        </button>
      ) : null}
    </div>
  );
}
