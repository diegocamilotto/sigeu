package br.edu.utfpr.dv.rest;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;

import javax.ejb.EJB;
import javax.ejb.Stateless;
import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.POST;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

import br.edu.utfpr.dv.sigeu.config.Config;
import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.CategoriaItemReserva;
import br.edu.utfpr.dv.sigeu.entities.ItemReserva;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.entities.Reserva;
import br.edu.utfpr.dv.sigeu.entities.TipoReserva;
import br.edu.utfpr.dv.sigeu.enumeration.StatusReserva;
import br.edu.utfpr.dv.sigeu.exception.ExisteReservaConcorrenteException;
import br.edu.utfpr.dv.sigeu.service.CategoriaItemReservaService;
import br.edu.utfpr.dv.sigeu.service.EmailService;
import br.edu.utfpr.dv.sigeu.service.ItemReservaService;
import br.edu.utfpr.dv.sigeu.service.PessoaService;
import br.edu.utfpr.dv.sigeu.service.ReservaService;
import br.edu.utfpr.dv.sigeu.service.TipoReservaService;
import br.edu.utfpr.dv.sigeu.vo.ReservaVO;

/**
 * Endpoints de reservas usados pela interface React.
 * Camada REST: orquestra request/response e delega regras/consultas aos Services.
 */
@Stateless
@Path("/reservations")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ReservationResource {

    @EJB
    private ReservaService reservaService;

    @EJB
    private ItemReservaService itemReservaService;

    @EJB
    private TipoReservaService tipoReservaService;

    @EJB
    private CategoriaItemReservaService categoriaService;

    @EJB
    private PessoaService pessoaService;

    @EJB
    private EmailService emailService;

    @Context
    private HttpServletRequest request;

    @GET
    @Path("/mine")
    public List<Dtos.ReservationDTO> mine(@QueryParam("from") String from, @QueryParam("to") String to) {
	Pessoa pessoa = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Date inicio = parseDateOrDefault(from, primeiroDiaDoMes());
	Date fim = parseDateOrDefault(to, adicionarDias(inicio, 60));
	if (fim.before(inicio)) {
	    throw new ApiException(400, "A data final não pode ser anterior à data inicial.");
	}

	return toDTOs(reservaService.listarMinhasReservas(campus, pessoa, inicio, fim));
    }

    @GET
    @Path("/agenda")
    public List<Dtos.ReservationDTO> agenda(@QueryParam("date") String date, @QueryParam("from") String from, @QueryParam("to") String to,
	    @QueryParam("start") String start, @QueryParam("end") String end, @QueryParam("categoryId") Integer categoryId,
	    @QueryParam("itemId") Integer itemId, @QueryParam("typeId") Integer typeId, @QueryParam("user") String user) {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Date dataInicio;
	Date dataFim;
	if (!isBlank(from) || !isBlank(to)) {
	    dataInicio = parseDateOrDefault(from, truncar(new Date()));
	    dataFim = parseDateOrDefault(to, dataInicio);
	} else {
	    dataInicio = parseDateOrDefault(date, truncar(new Date()));
	    dataFim = dataInicio;
	}
	if (dataFim.before(dataInicio)) {
	    throw new ApiException(400, "A data final não pode ser anterior à data inicial.");
	}

	Date horaInicio = parseHoraOpcional(start, "00:00");
	Date horaFim = parseHoraOpcional(end, "23:59");
	if (!horaFim.after(horaInicio)) {
	    throw new ApiException(400, "A hora final deve ser maior que a hora inicial.");
	}

	String nomeUsuario = user == null ? null : user.trim();
	if (nomeUsuario != null && nomeUsuario.isEmpty()) {
	    nomeUsuario = null;
	}

	return toDTOs(reservaService.listarAgenda(campus, dataInicio, dataFim, horaInicio, horaFim, categoryId, itemId, typeId, nomeUsuario));
    }

    @GET
    @Path("/availability")
    public List<Dtos.ItemDTO> availability(@QueryParam("date") String date, @QueryParam("start") String start, @QueryParam("end") String end,
	    @QueryParam("categoryId") Integer categoryId, @QueryParam("itemId") Integer itemId) throws Exception {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Date dia = parseDate(date, "date");
	Date horaInicio = parseTime(start, "start");
	Date horaFim = parseTime(end, "end");
	if (!horaFim.after(horaInicio)) {
	    throw new ApiException(400, "O horário final deve ser maior que o horário inicial.");
	}
	if (categoryId == null) {
	    throw new ApiException(400, "Informe a categoria.");
	}

	CategoriaItemReserva categoria = categoriaService.encontrePorId(categoryId);
	if (categoria == null) {
	    throw new ApiException(404, "Categoria não encontrada.");
	}
	ensureCampus(campus, categoria.getIdCampus());

	List<Dtos.ItemDTO> result = new ArrayList<Dtos.ItemDTO>();
	for (ItemReserva item : itemReservaService.listarDisponiveis(campus, categoria, dia, horaInicio, horaFim, itemId)) {
	    result.add(DtoMapper.item(item));
	}
	return result;
    }

    @POST
    public Response create(Dtos.CreateReservationRequest body) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	if (body == null) {
	    throw new ApiException(400, "Dados da reserva não informados.");
	}
	if (body.itemId == null) {
	    throw new ApiException(400, "Informe o recurso a ser reservado.");
	}
	if (body.typeId == null) {
	    throw new ApiException(400, "Informe o tipo da reserva.");
	}
	if (isBlank(body.motivo)) {
	    throw new ApiException(400, "Informe o motivo da reserva.");
	}

	Date dia = parseDate(body.date, "date");
	Date horaInicio = parseTime(body.start, "start");
	Date horaFim = parseTime(body.end, "end");
	if (!horaFim.after(horaInicio)) {
	    throw new ApiException(400, "O horário final deve ser maior que o horário inicial.");
	}

	ItemReserva item = itemReservaService.encontrePorId(body.itemId);
	if (item == null) {
	    throw new ApiException(404, "Recurso não encontrado.");
	}
	ensureCampus(campus, item.getIdCampus());
	if (!item.getAtivo()) {
	    throw new ApiException(400, "Recurso inativo.");
	}

	validarPeriodoLetivo(campus, dia, item);
	validarAntecedencia(item, dia, horaInicio);

	TipoReserva tipo = tipoReservaService.encontrePorId(body.typeId);
	if (tipo == null) {
	    throw new ApiException(404, "Tipo de reserva não encontrado.");
	}
	ensureCampus(campus, tipo.getIdCampus());
	if (!tipo.getAtivo()) {
	    throw new ApiException(400, "Tipo de reserva inativo.");
	}

	Pessoa usuario = login;
	if (login.getAdmin() && body.userId != null) {
	    usuario = pessoaService.encontrePorId(body.userId);
	    if (usuario == null) {
		throw new ApiException(404, "Usuário da reserva não encontrado.");
	    }
	    ensureCampus(campus, usuario.getIdCampus());
	}

	String email = resolverEmail(login, usuario, body.emailNotificacao);

	boolean semanal = "WEEKLY".equalsIgnoreCase(body.repeat) || "SEMANAL".equalsIgnoreCase(body.repeat);
	List<Date> datas = new ArrayList<Date>();
	datas.add(dia);

	if (semanal) {
	    Date limite = parseDate(body.repeatUntil, "repeatUntil");
	    if (limite.before(dia)) {
		throw new ApiException(400, "A data final da repetição deve ser posterior à data inicial.");
	    }
	    validarPeriodoLimite(campus, limite);
	    datas = datasSemanais(dia, limite);
	}

	for (Date data : datas) {
	    if (!reservaService.disponivel(campus, item, data, horaInicio, horaFim, null)) {
		throw new ApiException(409, "Já existe uma reserva efetivada para " + item.getNome() + " em " + DtoMapper.formatDate(data) + " das "
			+ DtoMapper.formatTime(horaInicio) + " às " + DtoMapper.formatTime(horaFim) + ".");
	    }
	}

	List<Dtos.ReservationDTO> criadas = new ArrayList<Dtos.ReservationDTO>();
	for (Date data : datas) {
	    Reserva reserva = novaReserva(campus, login, usuario, item, tipo, data, horaInicio, horaFim, body.motivo.trim(), email);
	    try {
		reservaService.criar(campus, login, reserva);
	    } catch (Exception e) {
		throw new ApiException(500, "Não foi possível gravar a reserva: " + e.getMessage(), e);
	    }
	    enviarConfirmacao(campus, reserva);
	    criadas.add(DtoMapper.reservation(reserva));
	}

	return Response.status(Response.Status.CREATED).entity(criadas).build();
    }

    @POST
    @Path("/{id}/cancel")
    public Dtos.ReservationDTO cancel(@PathParam("id") Integer id, Dtos.CancelRequest body) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	if (body == null || isBlank(body.motivo)) {
	    throw new ApiException(400, "Informe o motivo do cancelamento.");
	}

	Reserva reserva = reservaService.pesquisaReservaPorId(id);
	if (reserva == null) {
	    throw new ApiException(404, "Reserva não encontrada.");
	}
	ensureCampus(campus, reserva.getIdCampus());
	if (!login.getAdmin() && !ehDono(reserva, login)) {
	    throw new ApiException(403, "Você não tem permissão para cancelar esta reserva.");
	}

	String motivo = body.motivo.trim();
	enviarCancelamento(reserva, login, motivo);
	reservaService.cancelaReserva(reserva, motivo);
	return DtoMapper.reservation(reserva);
    }

    @GET
    @Path("/pending")
    public List<Dtos.ReservationDTO> pending() {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<Dtos.ReservationDTO> result = new ArrayList<Dtos.ReservationDTO>();
	for (ReservaVO vo : reservaService.listaReservasPendentes(campus, login)) {
	    result.add(DtoMapper.reservation(vo.getReserva()));
	}
	return result;
    }

    @POST
    @Path("/{id}/approve")
    public Dtos.ReservationDTO approve(@PathParam("id") Integer id) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Reserva reserva = reservaService.pesquisaReservaPorId(id);
	if (reserva == null) {
	    throw new ApiException(404, "Reserva não encontrada.");
	}
	try {
	    reservaService.aprovarPendente(campus, login, reserva);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	} catch (IllegalArgumentException e) {
	    throw new ApiException(400, e.getMessage());
	} catch (ExisteReservaConcorrenteException e) {
	    throw new ApiException(409, "Já existe outra reserva efetivada para este recurso no mesmo horário.");
	}
	enviarConfirmacao(campus, reserva);
	return DtoMapper.reservation(reserva);
    }

    @POST
    @Path("/{id}/reject")
    public Dtos.ReservationDTO reject(@PathParam("id") Integer id, Dtos.CancelRequest body) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	if (body == null || isBlank(body.motivo)) {
	    throw new ApiException(400, "Informe o motivo da recusa.");
	}
	Reserva reserva = reservaService.pesquisaReservaPorId(id);
	if (reserva == null) {
	    throw new ApiException(404, "Reserva não encontrada.");
	}
	try {
	    reservaService.recusarPendente(campus, login, reserva, body.motivo);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	} catch (IllegalArgumentException e) {
	    throw new ApiException(400, e.getMessage());
	}
	enviarCancelamento(reserva, login, body.motivo.trim());
	return DtoMapper.reservation(reserva);
    }

    /**
     * Aprovação/recusa em lote em uma única requisição. Delegação: Service valida e
     * persiste atomicamente via ReservaService.alterar(...).
     */
    @POST
    @Path("/{id}/pendente")
    public Dtos.ReservationDTO marcarPendente(@PathParam("id") Integer id) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Reserva reserva = reservaService.pesquisaReservaPorId(id);
	if (reserva == null) {
	    throw new ApiException(404, "Reserva não encontrada.");
	}
	try {
	    reservaService.marcarComoPendenteDebug(campus, login, reserva);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	} catch (IllegalArgumentException e) {
	    throw new ApiException(400, e.getMessage());
	}
	return DtoMapper.reservation(reserva);
    }

    /**
     * Cancelamento em lote em uma única requisição (atômico via ReservaService.alterar).
     */
    @POST
    @Path("/batch-cancel")
    public List<Dtos.ReservationDTO> batchCancel(Dtos.BatchCancelRequest body) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<Reserva> alteradas;
	try {
	    alteradas = reservaService.prepararCancelamentoLote(campus, login, body == null ? null : body.ids, body == null ? null : body.motivo);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	} catch (IllegalArgumentException e) {
	    throw new ApiException(400, e.getMessage());
	} catch (java.util.NoSuchElementException e) {
	    throw new ApiException(404, e.getMessage());
	}

	try {
	    reservaService.alterar(campus, login, alteradas, "Cancelamento em lote de " + alteradas.size() + " reserva(s)");
	} catch (ExisteReservaConcorrenteException e) {
	    throw new ApiException(409, e.getMessage());
	}

	List<Dtos.ReservationDTO> resultado = new ArrayList<Dtos.ReservationDTO>();
	for (Reserva reserva : alteradas) {
	    enviarCancelamento(reserva, login, reserva.getMotivoCancelamento());
	    resultado.add(DtoMapper.reservation(reserva));
	}
	return resultado;
    }

    @POST
    @Path("/batch-decision")
    public List<Dtos.ReservationDTO> batchDecision(Dtos.BatchDecisionRequest body) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<ReservaService.DecisaoReserva> decisions = new ArrayList<ReservaService.DecisaoReserva>();
	if (body != null && body.decisions != null) {
	    for (Dtos.ReservationDecisionDTO d : body.decisions) {
		decisions.add(new ReservaService.DecisaoReserva(d == null ? null : d.idReserva, d == null ? null : d.action,
			d == null ? null : d.motivo));
	    }
	}

	ReservaService.ReservaLoteResultado lote;
	try {
	    lote = reservaService.prepararDecisaoLote(campus, login, decisions, body == null ? null : body.motivo);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	} catch (IllegalArgumentException e) {
	    throw new ApiException(400, e.getMessage());
	} catch (java.util.NoSuchElementException e) {
	    throw new ApiException(404, e.getMessage());
	} catch (ExisteReservaConcorrenteException e) {
	    throw new ApiException(409, e.getMessage());
	}

	String motivoTransacao;
	if (lote.temAprovacao && lote.temRecusa) {
	    motivoTransacao = "Aprovação/recusa em lote de " + lote.reservas.size() + " reserva(s)";
	} else if (lote.temAprovacao) {
	    motivoTransacao = "Aprovação em lote de " + lote.reservas.size() + " reserva(s)";
	} else {
	    motivoTransacao = "Recusa em lote de " + lote.reservas.size() + " reserva(s)";
	}

	try {
	    reservaService.alterar(campus, login, lote.reservas, motivoTransacao);
	} catch (ExisteReservaConcorrenteException e) {
	    throw new ApiException(409, e.getMessage());
	}

	List<Dtos.ReservationDTO> resultado = new ArrayList<Dtos.ReservationDTO>();
	for (Reserva reserva : lote.reservas) {
	    if (StatusReserva.EFETIVADA.getStatus().equals(reserva.getStatus())) {
		enviarConfirmacao(campus, reserva);
	    } else if (StatusReserva.CANCELADA.getStatus().equals(reserva.getStatus())) {
		enviarCancelamento(reserva, login, reserva.getMotivoCancelamento());
	    }
	    resultado.add(DtoMapper.reservation(reserva));
	}
	return resultado;
    }

    /* ===================== helpers REST/adaptação ===================== */

    private Reserva novaReserva(Campus campus, Pessoa login, Pessoa usuario, ItemReserva item, TipoReserva tipo, Date data, Date horaInicio,
	    Date horaFim, String motivo, String email) {
	Reserva reserva = new Reserva();
	reserva.setData(data);
	reserva.setHoraInicio(horaInicio);
	reserva.setHoraFim(horaFim);
	reserva.setIdCampus(campus);
	reserva.setIdPessoa(login);
	reserva.setIdUsuario(usuario);
	reserva.setNomeUsuario(usuario.getNomeCompleto());
	reserva.setEmailNotificacao(email);
	reserva.setIdItemReserva(item);
	reserva.setIdTipoReserva(tipo);
	reserva.setMotivo(motivo);
	reserva.setRotulo(left(tipo.getDescricao() == null ? "" : tipo.getDescricao().trim(), 32));
	return reserva;
    }

    private String resolverEmail(Pessoa login, Pessoa usuario, String informado) {
	if (!login.getAdmin() && !SessionSupport.permiteAlterarEmailsNotificacao(login)) {
	    return login.getEmail();
	}
	// O campo aceita vários e-mails separados por espaço ou ';'. Normaliza para ';'.
	String email = emailService.juntarDestinatarios(emailService.destinatariosNotificacao(informado));
	if (email.length() == 0) {
	    email = usuario.getEmail() == null ? "" : usuario.getEmail().trim();
	}
	if (email.length() == 0) {
	    email = login.getEmail() == null ? "" : login.getEmail().trim();
	}
	if (email.length() > EmailService.MAX_EMAIL_NOTIFICACAO) {
	    throw new ApiException(400, "Os e-mails de notificação devem ocupar no máximo "
		    + EmailService.MAX_EMAIL_NOTIFICACAO + " caracteres.");
	}
	return email;
    }

    private void validarAntecedencia(ItemReserva item, Date dia, Date horaInicio) {
	Integer horas = item.getNumeroHorasAntecedencia();
	if (horas == null || horas.intValue() <= 0) {
	    return;
	}
	Calendar reserva = Calendar.getInstance();
	Calendar data = Calendar.getInstance();
	data.setTime(dia);
	Calendar hora = Calendar.getInstance();
	hora.setTime(horaInicio);
	reserva.set(Calendar.YEAR, data.get(Calendar.YEAR));
	reserva.set(Calendar.MONTH, data.get(Calendar.MONTH));
	reserva.set(Calendar.DAY_OF_MONTH, data.get(Calendar.DAY_OF_MONTH));
	reserva.set(Calendar.HOUR_OF_DAY, hora.get(Calendar.HOUR_OF_DAY));
	reserva.set(Calendar.MINUTE, hora.get(Calendar.MINUTE));
	reserva.set(Calendar.SECOND, 0);
	reserva.set(Calendar.MILLISECOND, 0);

	Calendar limite = Calendar.getInstance();
	limite.add(Calendar.HOUR_OF_DAY, horas.intValue());
	if (reserva.before(limite)) {
	    throw new ApiException(400, "Este recurso exige reserva com pelo menos " + horas + " hora(s) de antecedência.");
	}
    }

    private void validarPeriodoLetivo(Campus campus, Date dia, ItemReserva item) {
	if (!item.isValidaPeriodoLetivo()) {
	    return;
	}
	try {
	    if (!reservaService.pesquisaPeriodoLetivoValidoParaData(campus, dia)) {
		throw new ApiException(400, "A data informada está fora do período letivo configurado para este recurso.");
	    }
	} catch (ApiException e) {
	    throw e;
	} catch (Exception e) {
	    throw new ApiException(500, "Não foi possível validar o período letivo.", e);
	}
    }

    private void validarPeriodoLimite(Campus campus, Date limite) {
	try {
	    if (!reservaService.pesquisaPeriodoLetivoValidoParaData(campus, limite)) {
		throw new ApiException(400, "A data final da repetição está fora do período letivo.");
	    }
	} catch (ApiException e) {
	    throw e;
	} catch (Exception e) {
	    throw new ApiException(500, "Não foi possível validar o período letivo.", e);
	}
    }

    private List<Date> datasSemanais(Date inicio, Date limite) {
	List<Date> datas = new ArrayList<Date>();
	Calendar calendar = Calendar.getInstance();
	calendar.setTime(truncar(inicio));
	Calendar fim = Calendar.getInstance();
	fim.setTime(truncar(limite));

	while (!calendar.after(fim)) {
	    datas.add(calendar.getTime());
	    calendar.add(Calendar.DAY_OF_MONTH, 7);
	}
	return datas;
    }

    private void ensureCampus(Campus esperado, Campus atual) {
	try {
	    reservaService.validarCampus(esperado, atual);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	}
    }

    private void ensureAutorizador(Reserva reserva, Pessoa login) {
	try {
	    reservaService.validarAutorizador(reserva, login);
	} catch (SecurityException e) {
	    throw new ApiException(403, e.getMessage());
	}
    }

    private boolean ehDono(Reserva reserva, Pessoa login) {
	return (reserva.getIdPessoa() != null && reserva.getIdPessoa().getIdPessoa().equals(login.getIdPessoa()))
		|| (reserva.getIdUsuario() != null && reserva.getIdUsuario().getIdPessoa().equals(login.getIdPessoa()));
    }

    private void enviarConfirmacao(Campus campus, Reserva reserva) {
	try {
	    List<String> emails = emailService.destinatariosNotificacao(reserva.getEmailNotificacao());
	    if (!emails.isEmpty()) {
		emailService.enviaEmailConfirmacao(campus, reserva, emails);
	    }
	} catch (Exception e) {
	    // não falha a operação se o e-mail não puder ser enviado
	}
    }

    private void enviarCancelamento(Reserva reserva, Pessoa autor, String motivo) {
	try {
	    List<String> emails = emailService.destinatariosNotificacao(reserva.getEmailNotificacao());
	    if (!emails.isEmpty()) {
		Campus campus = reserva.getIdCampus();
		emailService.enviaEmailCancelamento(campus, reserva, emails, autor, motivo);
	    }
	} catch (Exception e) {
	    // não falha a operação se o e-mail não puder ser enviado
	}
    }

    private Date parseDate(String value, String field) {
	if (isBlank(value)) {
	    throw new ApiException(400, "Informe o campo " + field + ".");
	}
	try {
	    SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd");
	    sdf.setLenient(false);
	    return sdf.parse(value);
	} catch (ParseException e) {
	    throw new ApiException(400, "Data inválida: " + value + ".");
	}
    }

    private Date parseDateOrDefault(String value, Date padrao) {
	if (isBlank(value)) {
	    return padrao;
	}
	return parseDate(value, "data");
    }

    private Date parseTime(String value, String field) {
	if (isBlank(value)) {
	    throw new ApiException(400, "Informe o campo " + field + ".");
	}
	try {
	    SimpleDateFormat sdf = new SimpleDateFormat("HH:mm");
	    sdf.setLenient(false);
	    return sdf.parse(value);
	} catch (ParseException e) {
	    throw new ApiException(400, "Horário inválido: " + value + ".");
	}
    }

    private Date parseHoraOpcional(String value, String padrao) {
	return parseTime(isBlank(value) ? padrao : value, "horário");
    }

    private Date truncar(Date date) {
	Calendar calendar = Calendar.getInstance();
	calendar.setTime(date);
	calendar.set(Calendar.HOUR_OF_DAY, 0);
	calendar.set(Calendar.MINUTE, 0);
	calendar.set(Calendar.SECOND, 0);
	calendar.set(Calendar.MILLISECOND, 0);
	return calendar.getTime();
    }

    private Date primeiroDiaDoMes() {
	Calendar calendar = Calendar.getInstance();
	calendar.set(Calendar.DAY_OF_MONTH, 1);
	return truncar(calendar.getTime());
    }

    private Date adicionarDias(Date date, int days) {
	Calendar calendar = Calendar.getInstance();
	calendar.setTime(date);
	calendar.add(Calendar.DAY_OF_MONTH, days);
	return calendar.getTime();
    }

    private static List<Dtos.ReservationDTO> toDTOs(List<Reserva> reservas) {
	List<Dtos.ReservationDTO> result = new ArrayList<Dtos.ReservationDTO>();
	if (reservas == null) {
	    return result;
	}
	for (Reserva reserva : reservas) {
	    result.add(DtoMapper.reservation(reserva));
	}
	return result;
    }

    private static String left(String value, int length) {
	if (value == null) {
	    return null;
	}
	return value.length() <= length ? value : value.substring(0, length);
    }

    private static boolean isBlank(String value) {
	return value == null || value.trim().length() == 0;
    }
}
