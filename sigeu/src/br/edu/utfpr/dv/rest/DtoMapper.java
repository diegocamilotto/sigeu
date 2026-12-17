package br.edu.utfpr.dv.rest;

import java.text.SimpleDateFormat;
import java.util.Date;

import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.CategoriaItemReserva;
import br.edu.utfpr.dv.sigeu.entities.Instituicao;
import br.edu.utfpr.dv.sigeu.entities.ItemReserva;
import br.edu.utfpr.dv.sigeu.entities.PeriodoLetivo;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.entities.Reserva;
import br.edu.utfpr.dv.sigeu.entities.TipoReserva;
import br.edu.utfpr.dv.sigeu.enumeration.StatusReserva;

/**
 * Converte entidades do domínio para os DTOs da API.
 *
 * A conversão é feita dentro da camada REST, preferencialmente dentro da
 * transação, para que os relacionamentos lazy já estejam inicializados.
 */
public final class DtoMapper {

    private static final String PATTERN_DATE = "yyyy-MM-dd";
    private static final String PATTERN_TIME = "HH:mm";
    private static final String PATTERN_DATE_TIME = "yyyy-MM-dd HH:mm:ss";

    private DtoMapper() {
    }

    public static String formatDate(Date date) {
	return format(date, PATTERN_DATE);
    }

    public static String formatTime(Date date) {
	return format(date, PATTERN_TIME);
    }

    public static String formatDateTime(Date date) {
	return format(date, PATTERN_DATE_TIME);
    }

    private static String format(Date date, String pattern) {
	if (date == null) {
	    return null;
	}
	return new SimpleDateFormat(pattern).format(date);
    }

    public static Dtos.CampusDTO campus(Campus campus) {
	if (campus == null) {
	    return null;
	}

	Dtos.CampusDTO dto = new Dtos.CampusDTO();
	dto.idCampus = campus.getIdCampus();
	dto.sigla = campus.getSigla();
	dto.nome = campus.getNome();
	dto.urlLogo = campus.getUrlLogo();

	Instituicao instituicao = campus.getIdInstituicao();
	if (instituicao != null) {
	    dto.idInstituicao = instituicao.getIdInstituicao();
	    dto.instituicaoSigla = instituicao.getSigla();
	    dto.instituicaoNome = instituicao.getNome();
	}

	return dto;
    }

    public static Dtos.UserDTO user(Pessoa pessoa, boolean permiteReservaRecorrente, boolean permiteAlterarEmailsNotificacao) {
	if (pessoa == null) {
	    return null;
	}

	Dtos.UserDTO dto = new Dtos.UserDTO();
	dto.idPessoa = pessoa.getIdPessoa();
	dto.nomeCompleto = pessoa.getNomeCompleto();
	dto.email = pessoa.getEmail();
	dto.admin = pessoa.getAdmin();
	dto.externo = pessoa.getExterno();
	dto.externoReserva = pessoa.isExternoReserva();
	dto.ativo = pessoa.getAtivo();
	dto.ldapCampus = pessoa.getLdapCampus();
	dto.permiteReservaRecorrente = permiteReservaRecorrente;
	dto.permiteAlterarEmailsNotificacao = permiteAlterarEmailsNotificacao;
	dto.debugMode = br.edu.utfpr.dv.sigeu.config.Config.getInstance().isDebugMode();
	dto.campus = campus(pessoa.getIdCampus());

	return dto;
    }

    public static Dtos.CategoryDTO category(CategoriaItemReserva categoria) {
	if (categoria == null) {
	    return null;
	}

	Dtos.CategoryDTO dto = new Dtos.CategoryDTO();
	dto.idCategoria = categoria.getIdCategoria();
	dto.nome = categoria.getNome();
	return dto;
    }

    public static Dtos.ItemDTO item(ItemReserva item) {
	if (item == null) {
	    return null;
	}

	Dtos.ItemDTO dto = new Dtos.ItemDTO();
	dto.idItemReserva = item.getIdItemReserva();
	dto.nome = item.getNome();
	dto.rotulo = item.getRotulo();
	dto.patrimonio = item.getPatrimonio();
	dto.detalhes = item.getDetalhes();
	dto.ativo = item.getAtivo();
	dto.codigo = item.getCodigo();
	dto.numeroHorasAntecedencia = item.getNumeroHorasAntecedencia();
	dto.validaPeriodoLetivo = item.isValidaPeriodoLetivo();

	CategoriaItemReserva categoria = item.getIdCategoria();
	if (categoria != null) {
	    dto.categoriaId = categoria.getIdCategoria();
	    dto.categoriaNome = categoria.getNome();
	}

	Campus campus = item.getIdCampus();
	if (campus != null) {
	    dto.campusId = campus.getIdCampus();
	}

	return dto;
    }

    public static Dtos.TypeDTO type(TipoReserva tipo) {
	if (tipo == null) {
	    return null;
	}

	Dtos.TypeDTO dto = new Dtos.TypeDTO();
	dto.idTipoReserva = tipo.getIdTipoReserva();
	dto.descricao = tipo.getDescricao();
	return dto;
    }

    public static Dtos.PeriodDTO period(PeriodoLetivo periodo) {
	if (periodo == null) {
	    return null;
	}

	Dtos.PeriodDTO dto = new Dtos.PeriodDTO();
	dto.idPeriodoLetivo = periodo.getIdPeriodoLetivo();
	dto.nome = periodo.getNome();
	dto.dataInicio = formatDate(periodo.getDataInicio());
	dto.dataFim = formatDate(periodo.getDataFim());
	return dto;
    }

    public static Dtos.PersonDTO person(Pessoa pessoa) {
	if (pessoa == null) {
	    return null;
	}

	Dtos.PersonDTO dto = new Dtos.PersonDTO();
	dto.idPessoa = pessoa.getIdPessoa();
	dto.nomeCompleto = pessoa.getNomeCompleto();
	dto.email = pessoa.getEmail();
	return dto;
    }

    public static Dtos.ReservationDTO reservation(Reserva reserva) {
	if (reserva == null) {
	    return null;
	}

	Dtos.ReservationDTO dto = new Dtos.ReservationDTO();
	dto.idReserva = reserva.getIdReserva();
	dto.data = formatDate(reserva.getData());
	dto.horaInicio = formatTime(reserva.getHoraInicio());
	dto.horaFim = formatTime(reserva.getHoraFim());
	dto.nomeUsuario = reserva.getNomeUsuario();
	dto.emailNotificacao = reserva.getEmailNotificacao();
	dto.motivo = reserva.getMotivo();
	dto.rotulo = reserva.getRotulo();
	dto.cor = reserva.getCor();
	dto.motivoCancelamento = reserva.getMotivoCancelamento();
	dto.importado = reserva.getImportado();
	dto.dataGravacao = formatDateTime(reserva.getDataGravacao());

	Character status = reserva.getStatus();
	if (status != null) {
	    dto.status = String.valueOf(status);
	    StatusReserva statusReserva = StatusReserva.getFromStatus(status);
	    dto.statusDescricao = statusReserva == null ? null : statusReserva.getDescricao();
	}

	ItemReserva item = reserva.getIdItemReserva();
	if (item != null) {
	    dto.itemId = item.getIdItemReserva();
	    dto.itemNome = item.getNome();
	    dto.itemRotulo = item.getRotulo();

	    CategoriaItemReserva categoria = item.getIdCategoria();
	    if (categoria != null) {
		dto.categoriaId = categoria.getIdCategoria();
		dto.categoriaNome = categoria.getNome();
	    }
	}

	TipoReserva tipo = reserva.getIdTipoReserva();
	if (tipo != null) {
	    dto.tipoId = tipo.getIdTipoReserva();
	    dto.tipoDescricao = tipo.getDescricao();
	}

	Pessoa pessoa = reserva.getIdPessoa();
	if (pessoa != null) {
	    dto.pessoaId = pessoa.getIdPessoa();
	    dto.pessoaNome = pessoa.getNomeCompleto();
	}

	Pessoa usuario = reserva.getIdUsuario();
	if (usuario != null) {
	    dto.usuarioId = usuario.getIdPessoa();
	    dto.usuarioNome = usuario.getNomeCompleto();
	}

	Campus campus = reserva.getIdCampus();
	if (campus != null) {
	    dto.campusId = campus.getIdCampus();
	    dto.campusSigla = campus.getSigla();
	}

	if (reserva.getIdTransacao() != null) {
	    dto.idTransacao = reserva.getIdTransacao().getIdTransacao();
	}

	return dto;
    }
}
