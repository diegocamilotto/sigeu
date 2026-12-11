package br.edu.utfpr.dv.rest;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.logging.Level;
import java.util.logging.Logger;

import javax.ejb.EJB;
import javax.ejb.Stateless;
import javax.persistence.EntityManager;
import javax.persistence.PersistenceContext;
import javax.persistence.TemporalType;
import javax.persistence.TypedQuery;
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

import org.hibernate.Hibernate;

import br.edu.utfpr.dv.sigeu.config.Config;
import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.CategoriaItemReserva;
import br.edu.utfpr.dv.sigeu.entities.ItemReserva;
import br.edu.utfpr.dv.sigeu.entities.PeriodoLetivo;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.entities.Reserva;
import br.edu.utfpr.dv.sigeu.entities.TipoReserva;
import br.edu.utfpr.dv.sigeu.enumeration.StatusReserva;
import br.edu.utfpr.dv.sigeu.service.CategoriaItemReservaService;
import br.edu.utfpr.dv.sigeu.service.EmailService;
import br.edu.utfpr.dv.sigeu.service.ItemReservaService;
import br.edu.utfpr.dv.sigeu.service.PeriodoLetivoService;
import br.edu.utfpr.dv.sigeu.service.PessoaService;
import br.edu.utfpr.dv.sigeu.service.ReservaService;
import br.edu.utfpr.dv.sigeu.service.TipoReservaService;
import br.edu.utfpr.dv.sigeu.vo.ReservaVO;

/**
 * Endpoints de reservas usados pela interface React.
 *
 * As regras de gravação e cancelamento continuam sendo executadas pelos
 * services/EJBs existentes. Apenas as consultas de leitura são feitas aqui,
 * com fetch joins, para devolver DTOs sem relacionamentos lazy.
 */
@Stateless
@Path("/reservations")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ReservationResource {

    private static final Logger LOG = Logger.getLogger(ReservationResource.class.getName());
    private static final String STATUS_EFETIVADA = String.valueOf(StatusReserva.EFETIVADA.getStatus());

    @PersistenceContext(unitName = "sigeuPU")
    private EntityManager em;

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
    private PeriodoLetivoService periodoLetivoService;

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

	StringBuilder hql = new StringBuilder();
	hql.append("SELECT DISTINCT r FROM Reserva r ");
	hql.append("JOIN FETCH r.idCampus c ");
	hql.append("JOIN FETCH r.idItemReserva i ");
	hql.append("JOIN FETCH i.idCategoria cat ");
	hql.append("JOIN FETCH r.idTipoReserva t ");
	hql.append("JOIN FETCH r.idPessoa p ");
	hql.append("JOIN FETCH r.idUsuario u ");
	hql.append("LEFT JOIN FETCH r.idTransacao tr ");
	hql.append("WHERE c.idCampus = :idCampus ");
	hql.append("AND r.data BETWEEN :inicio AND :fim ");
	hql.append("AND (p.idPessoa = :idPessoa OR u.idPessoa = :idPessoa) ");
	hql.append("ORDER BY r.data DESC, r.horaInicio DESC");

	TypedQuery<Reserva> query = em.createQuery(hql.toString(), Reserva.class);
	query.setParameter("idCampus", campus.getIdCampus());
	query.setParameter("idPessoa", pessoa.getIdPessoa());
	query.setParameter("inicio", inicio, TemporalType.DATE);
	query.setParameter("fim", fim, TemporalType.DATE);

	return toDTOs(query.getResultList());
    }

    @GET
    @Path("/agenda")
    public List<Dtos.ReservationDTO> agenda(@QueryParam("date") String date, @QueryParam("from") String from,
	    @QueryParam("to") String to, @QueryParam("start") String start, @QueryParam("end") String end,
	    @QueryParam("categoryId") Integer categoryId, @QueryParam("itemId") Integer itemId,
	    @QueryParam("typeId") Integer typeId, @QueryParam("user") String user) {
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

	StringBuilder hql = new StringBuilder();
	hql.append("SELECT DISTINCT r FROM Reserva r ");
	hql.append("JOIN FETCH r.idCampus c ");
	hql.append("JOIN FETCH r.idItemReserva i ");
	hql.append("JOIN FETCH i.idCategoria cat ");
	hql.append("JOIN FETCH r.idTipoReserva t ");
	hql.append("JOIN FETCH r.idPessoa p ");
	hql.append("JOIN FETCH r.idUsuario u ");
	hql.append("WHERE c.idCampus = :idCampus AND r.status = :status ");
	hql.append("AND r.data BETWEEN :dataInicio AND :dataFim ");
	hql.append("AND r.horaInicio >= :horaInicio AND r.horaFim <= :horaFim ");

	if (categoryId != null) {
	    hql.append("AND cat.idCategoria = :idCategoria ");
	}
	if (itemId != null) {
	    hql.append("AND i.idItemReserva = :idItemReserva ");
	}
	if (typeId != null) {
	    hql.append("AND t.idTipoReserva = :idTipoReserva ");
	}
	if (nomeUsuario != null) {
	    hql.append("AND UPPER(r.nomeUsuario) LIKE :nomeUsuario ");
	}
	hql.append("ORDER BY r.data ASC, r.horaInicio ASC, i.nome ASC");

	TypedQuery<Reserva> query = em.createQuery(hql.toString(), Reserva.class);
	query.setParameter("idCampus", campus.getIdCampus());
	query.setParameter("status", StatusReserva.EFETIVADA.getStatus());
	query.setParameter("dataInicio", dataInicio, TemporalType.DATE);
	query.setParameter("dataFim", dataFim, TemporalType.DATE);
	query.setParameter("horaInicio", horaInicio, TemporalType.TIME);
	query.setParameter("horaFim", horaFim, TemporalType.TIME);

	if (categoryId != null) {
	    query.setParameter("idCategoria", categoryId);
	}
	if (itemId != null) {
	    query.setParameter("idItemReserva", itemId);
	}
	if (typeId != null) {
	    query.setParameter("idTipoReserva", typeId);
	}
	if (nomeUsuario != null) {
	    query.setParameter("nomeUsuario", "%" + nomeUsuario.toUpperCase() + "%");
	}

	return toDTOs(query.getResultList());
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

	StringBuilder hql = new StringBuilder();
	hql.append("SELECT i FROM ItemReserva i ");
	hql.append("JOIN FETCH i.idCategoria cat ");
	hql.append("JOIN FETCH i.idCampus c ");
	hql.append("WHERE c.idCampus = :idCampus AND cat.idCategoria = :idCategoria AND i.ativo = true ");
	hql.append("AND NOT EXISTS (SELECT r FROM Reserva r WHERE r.idItemReserva = i AND r.data = :data ");
	hql.append("AND r.status = :status AND r.horaInicio < :horaFim AND r.horaFim > :horaInicio) ");

	if (itemId != null) {
	    hql.append("AND i.idItemReserva = :idItemReserva ");
	}
	hql.append("ORDER BY i.nome ASC");

	TypedQuery<ItemReserva> query = em.createQuery(hql.toString(), ItemReserva.class);
	query.setParameter("idCampus", campus.getIdCampus());
	query.setParameter("idCategoria", categoryId);
	query.setParameter("data", dia, TemporalType.DATE);
	query.setParameter("status", StatusReserva.EFETIVADA.getStatus());
	query.setParameter("horaInicio", horaInicio, TemporalType.TIME);
	query.setParameter("horaFim", horaFim, TemporalType.TIME);

	if (itemId != null) {
	    query.setParameter("idItemReserva", itemId);
	}

	List<Dtos.ItemDTO> result = new ArrayList<Dtos.ItemDTO>();
	for (ItemReserva item : query.getResultList()) {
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
	    if (!disponivel(campus, item, data, horaInicio, horaFim, null)) {
		throw new ApiException(409, "Já existe uma reserva efetivada para " + item.getNome() + " em "
			+ DtoMapper.formatDate(data) + " das " + DtoMapper.formatTime(horaInicio) + " às "
			+ DtoMapper.formatTime(horaFim) + ".");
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
	ensureCampus(campus, reserva.getIdCampus());
	ensureAutorizador(reserva, login);

	if (!StatusReserva.PENDENTE.getStatus().equals(reserva.getStatus())) {
	    throw new ApiException(400, "Esta reserva não está pendente.");
	}

	/*
	 * Mesma checagem realizada pela interface JSF ao autorizar reservas,
	 * evitando que duas pré-reservas concorrentes sejam efetivadas.
	 */
	if (!disponivel(campus, reserva.getIdItemReserva(), reserva.getData(), reserva.getHoraInicio(), reserva.getHoraFim(),
		reserva.getIdReserva())) {
	    throw new ApiException(409, "Já existe outra reserva efetivada para este recurso no mesmo horário.");
	}

	reserva.setIdAutorizador(login);
	reservaService.modificaStatus(reserva, StatusReserva.EFETIVADA);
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
	ensureCampus(campus, reserva.getIdCampus());
	ensureAutorizador(reserva, login);

	if (!StatusReserva.PENDENTE.getStatus().equals(reserva.getStatus())) {
	    throw new ApiException(400, "Esta reserva não está pendente.");
	}

	String motivo = body.motivo.trim();
	enviarCancelamento(reserva, login, motivo);
	reservaService.cancelaReserva(reserva, motivo);

	return DtoMapper.reservation(reserva);
    }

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

    private boolean disponivel(Campus campus, ItemReserva item, Date data, Date horaInicio, Date horaFim, Integer ignorarReservaId) {
	StringBuilder hql = new StringBuilder();
	hql.append("SELECT COUNT(r) FROM Reserva r WHERE r.idCampus.idCampus = :idCampus ");
	hql.append("AND r.idItemReserva.idItemReserva = :idItem ");
	hql.append("AND r.data = :data AND r.status = :status ");
	hql.append("AND r.horaInicio < :horaFim AND r.horaFim > :horaInicio ");
	if (ignorarReservaId != null) {
	    hql.append("AND r.idReserva <> :ignorar ");
	}

	TypedQuery<Long> query = em.createQuery(hql.toString(), Long.class);
	query.setParameter("idCampus", campus.getIdCampus());
	query.setParameter("idItem", item.getIdItemReserva());
	query.setParameter("data", data, TemporalType.DATE);
	query.setParameter("status", StatusReserva.EFETIVADA.getStatus());
	query.setParameter("horaInicio", horaInicio, TemporalType.TIME);
	query.setParameter("horaFim", horaFim, TemporalType.TIME);
	if (ignorarReservaId != null) {
	    query.setParameter("ignorar", ignorarReservaId);
	}

	return query.getSingleResult().longValue() == 0;
    }

    private String resolverEmail(Pessoa login, Pessoa usuario, String informado) {
	String email = informado == null ? null : informado.trim();

	if (!login.getAdmin()) {
	    return login.getEmail();
	}

	if (email == null || email.length() == 0 || email.indexOf('@') <= 0) {
	    email = usuario.getEmail();
	}
	if (email == null || email.length() == 0 || email.indexOf('@') <= 0) {
	    throw new ApiException(400, "Informe um endereço de e-mail válido para notificação.");
	}
	return email;
    }

    private void enviarConfirmacao(Campus campus, Reserva reserva) {
	try {
	    if (Config.getInstance().isSendMail()) {
		String[] emails = emailService.getEmailFromReserva(reserva);
		emailService.enviaEmailConfirmacao(campus, reserva, emails);
	    }
	} catch (Exception e) {
	    LOG.log(Level.WARNING, "Falha ao enviar e-mail de confirmação da reserva " + reserva.getIdReserva(), e);
	}
    }

    private void enviarCancelamento(Reserva reserva, Pessoa login, String motivo) {
	try {
	    if (Config.getInstance().isSendMail()) {
		String[] emails = emailService.getEmailFromReserva(reserva);
		emailService.enviaEmailCancelamento(reserva.getIdCampus(), reserva, emails, login, motivo);
	    }
	} catch (Exception e) {
	    LOG.log(Level.WARNING, "Falha ao enviar e-mail de cancelamento da reserva " + reserva.getIdReserva(), e);
	}
    }

    private void ensureAutorizador(Reserva reserva, Pessoa login) {
	if (login.getAdmin()) {
	    return;
	}

	Hibernate.initialize(reserva.getIdItemReserva().getPessoaList());
	if (reserva.getIdItemReserva().getPessoaList() != null) {
	    for (Pessoa autorizador : reserva.getIdItemReserva().getPessoaList()) {
		if (autorizador.getIdPessoa().equals(login.getIdPessoa())) {
		    return;
		}
	    }
	}

	throw new ApiException(403, "Você não é autorizador deste recurso.");
    }

    private boolean ehDono(Reserva reserva, Pessoa pessoa) {
	return reserva.getIdPessoa() != null && pessoa.getIdPessoa().equals(reserva.getIdPessoa().getIdPessoa())
		|| reserva.getIdUsuario() != null && pessoa.getIdPessoa().equals(reserva.getIdUsuario().getIdPessoa());
    }

    private void ensureCampus(Campus esperado, Campus encontrado) {
	if (esperado == null || encontrado == null || !esperado.getIdCampus().equals(encontrado.getIdCampus())) {
	    throw new ApiException(403, "Registro de outro campus.");
	}
    }

    private List<Dtos.ReservationDTO> toDTOs(List<Reserva> reservas) {
	List<Dtos.ReservationDTO> result = new ArrayList<Dtos.ReservationDTO>();
	for (Reserva reserva : reservas) {
	    result.add(DtoMapper.reservation(reserva));
	}
	return result;
    }

    private List<Date> datasSemanais(Date inicio, Date limite) {
	List<Date> datas = new ArrayList<Date>();
	Set<String> vistos = new HashSet<String>();
	SimpleDateFormat key = new SimpleDateFormat("yyyy-MM-dd");

	Calendar calendar = Calendar.getInstance();
	calendar.setTime(inicio);

	while (!calendar.getTime().after(limite)) {
	    Date data = truncar(calendar.getTime());
	    if (vistos.add(key.format(data))) {
		datas.add(data);
	    }
	    calendar.add(Calendar.DAY_OF_MONTH, 7);
	}

	return datas;
    }

    /**
     * Espelha a validação de período letivo feita pela tela JSF antes de
     * permitir a reserva de itens marcados com "valida período letivo".
     */
    private void validarPeriodoLetivo(Campus campus, Date data, ItemReserva item) throws Exception {
	if (item == null || !item.isValidaPeriodoLetivo()) {
	    return;
	}

	Date dia = truncar(data);
	PeriodoLetivo periodo = periodoLetivoService.encontreAtual(campus, dia);

	if (periodo == null) {
	    throw new ApiException(400, "Nenhum período letivo cadastrado para a data informada. Consulte o DERDI.");
	}
	if (dia.after(periodo.getDataFim())) {
	    throw new ApiException(400, "Não são permitidas reservas para o final do semestre atual. Consulte o DERDI.");
	}
    }

    /**
     * A data limite de repetição semanal também precisa estar dentro de um
     * período letivo, como na interface antiga.
     */
    private void validarPeriodoLimite(Campus campus, Date limite) throws Exception {
	if (periodoLetivoService.encontreAtual(campus, truncar(limite)) == null) {
	    throw new ApiException(400,
		    "A data limite de repetição deve respeitar o calendário acadêmico vigente (último dia de aula).");
	}
    }

    /**
     * Espelha a validação de antecedência mínima configurada no recurso.
     */
    private void validarAntecedencia(ItemReserva item, Date data, Date horaInicio) {
	Integer antecedencia = item.getNumeroHorasAntecedencia();
	if (antecedencia == null || antecedencia.intValue() <= 0) {
	    return;
	}

	Calendar inicio = Calendar.getInstance();
	inicio.setTime(data);
	Calendar hora = Calendar.getInstance();
	hora.setTime(horaInicio);
	inicio.set(Calendar.HOUR_OF_DAY, hora.get(Calendar.HOUR_OF_DAY));
	inicio.set(Calendar.MINUTE, hora.get(Calendar.MINUTE));
	inicio.set(Calendar.SECOND, 0);
	inicio.set(Calendar.MILLISECOND, 0);

	long horas = (inicio.getTimeInMillis() - System.currentTimeMillis()) / (60L * 60L * 1000L);

	if (horas < antecedencia.intValue()) {
	    throw new ApiException(400, "Reserva de " + item.getNome() + " é permitida apenas com antecedência mínima de "
		    + antecedencia + " horas.");
	}
    }

    private Date parseDateOrDefault(String value, Date defaultValue) {
	if (isBlank(value)) {
	    return defaultValue;
	}
	return parseDate(value, "date");
    }

    private Date parseDate(String value, String field) {
	if (isBlank(value)) {
	    throw new ApiException(400, "Informe o campo " + field + ".");
	}
	SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd");
	format.setLenient(false);
	try {
	    return format.parse(value.trim());
	} catch (ParseException e) {
	    throw new ApiException(400, "Data inválida em " + field + ". Use o formato yyyy-MM-dd.");
	}
    }

    private Date parseTime(String value, String field) {
	if (isBlank(value)) {
	    throw new ApiException(400, "Informe o campo " + field + ".");
	}

	String text = value.trim();
	String pattern = text.length() > 5 ? "HH:mm:ss" : "HH:mm";

	SimpleDateFormat format = new SimpleDateFormat(pattern);
	format.setLenient(false);
	try {
	    return format.parse(text);
	} catch (ParseException e) {
	    throw new ApiException(400, "Horário inválido em " + field + ". Use o formato HH:mm.");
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
