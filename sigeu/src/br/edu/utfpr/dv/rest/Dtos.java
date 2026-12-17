package br.edu.utfpr.dv.rest;

/**
 * Objetos de transferência usados exclusivamente pela API REST.
 *
 * A API é uma camada adicional: os beans JSF, services e DAOs existentes
 * continuam sendo usados pela interface antiga sem qualquer alteração.
 */
public final class Dtos {

    private Dtos() {
    }

    public static class LoginRequest {
	public String email;
	public String password;

	public LoginRequest() {
	}
    }

    public static class ErrorResponse {
	public String message;

	public ErrorResponse() {
	}

	public ErrorResponse(String message) {
	    this.message = message;
	}
    }

    public static class MessageResponse {
	public String message;

	public MessageResponse() {
	}

	public MessageResponse(String message) {
	    this.message = message;
	}
    }

    public static class ConfigDTO {
	public boolean debugMode;
    }

    public static class CampusDTO {
	public Integer idCampus;
	public String sigla;
	public String nome;
	public String urlLogo;
	public Integer idInstituicao;
	public String instituicaoSigla;
	public String instituicaoNome;
    }

    public static class UserDTO {
	public Integer idPessoa;
	public String nomeCompleto;
	public String email;
	public boolean admin;
	public boolean externo;
	public boolean externoReserva;
	public boolean ativo;
	public String ldapCampus;
	public boolean permiteReservaRecorrente;
	public boolean permiteAlterarEmailsNotificacao;
	public boolean debugMode;
	public CampusDTO campus;
    }

    public static class CategoryDTO {
	public Integer idCategoria;
	public String nome;
    }

    public static class ItemDTO {
	public Integer idItemReserva;
	public String nome;
	public String rotulo;
	public String patrimonio;
	public String detalhes;
	public boolean ativo;
	public String codigo;
	public Integer numeroHorasAntecedencia;
	public boolean validaPeriodoLetivo;
	public Integer categoriaId;
	public String categoriaNome;
	public Integer campusId;
    }

    public static class TypeDTO {
	public Integer idTipoReserva;
	public String descricao;
    }

    public static class StatusDTO {
	public String value;
	public String label;

	public StatusDTO() {
	}

	public StatusDTO(String value, String label) {
	    this.value = value;
	    this.label = label;
	}
    }

    public static class PeriodDTO {
	public Integer idPeriodoLetivo;
	public String nome;
	public String dataInicio;
	public String dataFim;
    }

    public static class PersonDTO {
	public Integer idPessoa;
	public String nomeCompleto;
	public String email;
    }

    public static class ReservationDTO {
	public Integer idReserva;
	public String data;
	public String horaInicio;
	public String horaFim;
	public String nomeUsuario;
	public String emailNotificacao;
	public String motivo;
	public String rotulo;
	public String cor;
	public String status;
	public String statusDescricao;
	public String motivoCancelamento;
	public boolean importado;
	public String dataGravacao;
	public Integer itemId;
	public String itemNome;
	public String itemRotulo;
	public Integer categoriaId;
	public String categoriaNome;
	public Integer tipoId;
	public String tipoDescricao;
	public Integer pessoaId;
	public String pessoaNome;
	public Integer usuarioId;
	public String usuarioNome;
	public Integer campusId;
	public String campusSigla;
	public Integer idTransacao;
    }

    public static class CreateReservationRequest {
	public String date;
	public String start;
	public String end;
	public Integer itemId;
	public Integer typeId;
	public String motivo;
	public String emailNotificacao;
	public Integer userId;
	public String repeat;
	public String repeatUntil;

	public CreateReservationRequest() {
	}
    }

    public static class CancelRequest {
	public String motivo;

	public CancelRequest() {
	}
    }

    public static class ReservationDecisionDTO {
	public Integer idReserva;
	/** APPROVE ou REJECT */
	public String action;
	/** Motivo (obrigatório quando action=REJECT; opcional por item). */
	public String motivo;
    }

    public static class BatchDecisionRequest {
	public java.util.List<ReservationDecisionDTO> decisions;
	/** Motivo padrão para recusas (usado quando o item não informar motivo). */
	public String motivo;
    }

    public static class BatchCancelRequest {
	public java.util.List<Integer> ids;
	public String motivo;
    }
}
