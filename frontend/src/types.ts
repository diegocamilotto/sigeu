export interface Campus {
  idCampus: number;
  sigla: string;
  nome: string;
  urlLogo?: string | null;
  idInstituicao?: number;
  instituicaoSigla?: string;
  instituicaoNome?: string;
}

export interface User {
  idPessoa: number;
  nomeCompleto: string;
  email: string;
  admin: boolean;
  externo: boolean;
  externoReserva: boolean;
  ativo: boolean;
  ldapCampus?: string | null;
  permiteReservaRecorrente: boolean;
  permiteAlterarEmailsNotificacao?: boolean;
  debugMode?: boolean;
  campus: Campus | null;
}

export interface Category {
  idCategoria: number;
  nome: string;
}

export interface Item {
  idItemReserva: number;
  nome: string;
  rotulo: string;
  patrimonio?: string | null;
  detalhes?: string | null;
  ativo: boolean;
  codigo?: string | null;
  numeroHorasAntecedencia?: number | null;
  validaPeriodoLetivo: boolean;
  categoriaId?: number;
  categoriaNome?: string;
  campusId?: number;
}

export interface ReservationType {
  idTipoReserva: number;
  descricao: string;
}

export interface Period {
  idPeriodoLetivo: number;
  nome: string;
  dataInicio: string;
  dataFim: string;
}

export interface Person {
  idPessoa: number;
  nomeCompleto: string;
  email: string;
}

export interface Reservation {
  idReserva: number;
  data: string;
  horaInicio: string;
  horaFim: string;
  nomeUsuario: string;
  emailNotificacao?: string | null;
  motivo: string;
  rotulo?: string | null;
  cor?: string | null;
  status: "E" | "C" | "P" | string;
  statusDescricao?: string | null;
  motivoCancelamento?: string | null;
  importado: boolean;
  dataGravacao?: string | null;
  itemId?: number;
  itemNome?: string;
  itemRotulo?: string | null;
  categoriaId?: number;
  categoriaNome?: string;
  tipoId?: number;
  tipoDescricao?: string;
  pessoaId?: number;
  pessoaNome?: string;
  usuarioId?: number;
  usuarioNome?: string;
  campusId?: number;
  campusSigla?: string;
  idTransacao?: number;
}

export interface CreateReservationRequest {
  date: string;
  start: string;
  end: string;
  itemId: number;
  typeId: number;
  motivo: string;
  emailNotificacao?: string;
  userId?: number;
  repeat?: "WEEKLY";
  repeatUntil?: string;
}

export interface ApiMessage {
  message: string;
}
