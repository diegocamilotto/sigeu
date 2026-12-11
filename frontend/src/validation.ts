/**
 * Substitui os balões nativos de validação do navegador por mensagens
 * estilizadas no padrão do sistema (pt-BR).
 */
function messageFor(input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  const v = input.validity;
  if (v.valueMissing) {
    return input.tagName === "SELECT" ? "Selecione uma opção." : "Preencha este campo.";
  }
  if (v.typeMismatch) {
    if (input.type === "email") return "Informe um e-mail válido.";
    if (input.type === "url") return "Informe uma URL válida.";
    return "Informe um valor válido.";
  }
  if (v.tooShort) {
    const min = "minLength" in input ? input.minLength : undefined;
    return min ? `Use pelo menos ${min} caracteres.` : "O valor informado é curto demais.";
  }
  if (v.tooLong) {
    const max = "maxLength" in input ? input.maxLength : undefined;
    return max ? `Use no máximo ${max} caracteres.` : "O valor informado é longo demais.";
  }
  if (v.rangeUnderflow) return `O valor mínimo é ${input.getAttribute("min") || "permitido"}.`;
  if (v.rangeOverflow) return `O valor máximo é ${input.getAttribute("max") || "permitido"}.`;
  if (v.stepMismatch) return "Informe um valor válido.";
  if (v.patternMismatch) return input.title || "Informe um valor no formato solicitado.";
  if (v.badInput) return "Informe um valor válido.";
  return "Verifique este campo.";
}

function fieldContainer(el: HTMLElement): HTMLElement {
  return (
    el.closest<HTMLElement>(".field") ||
    el.closest<HTMLElement>(".availability-box") ||
    el.parentElement ||
    el
  );
}

function showMessage(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): void {
  const container = fieldContainer(el);
  container.dataset.validation = messageFor(el);
  container.classList.add("has-error");
  el.setAttribute("aria-invalid", "true");
}

function clearMessage(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): void {
  const container = fieldContainer(el);
  delete container.dataset.validation;
  container.classList.remove("has-error");
  el.removeAttribute("aria-invalid");
}

export function installFormValidation(): void {
  // Suprime o balão nativo e exibe mensagem estilizada.
  document.addEventListener(
    "invalid",
    (event) => {
      const el = event.target;
      if (
        !(
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        )
      ) {
        return;
      }
      event.preventDefault();
      showMessage(el);
    },
    true,
  );

  // Ao submeter, garante que a mensagem apareça no primeiro campo inválido
  // (o evento invalid dispara antes do submit; aqui focamos o primeiro).
  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const first = Array.from(form.elements).find(
        (node): node is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
          (node instanceof HTMLInputElement ||
            node instanceof HTMLSelectElement ||
            node instanceof HTMLTextAreaElement) &&
          !node.checkValidity(),
      );
      if (first) {
        showMessage(first);
        first.focus({ preventScroll: false });
        first.scrollIntoView?.({ block: "center", behavior: "smooth" });
      }
    },
    true,
  );

  const clear = (event: Event) => {
    const el = event.target;
    if (
      !(
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }
    if (el.getAttribute("aria-invalid") === "true" && el.checkValidity()) {
      clearMessage(el);
    }
  };

  document.addEventListener("input", clear, true);
  document.addEventListener("change", clear, true);
}
