package br.edu.utfpr.dv.rest;

import javax.ejb.EJB;
import javax.ejb.Stateless;
import javax.naming.CommunicationException;
import javax.naming.NamingException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpSession;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.POST;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;

import br.edu.utfpr.dv.sigeu.config.Config;
import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.exception.ServidorLdapNaoCadastradoException;
import br.edu.utfpr.dv.sigeu.exception.UsuarioDesativadoException;
import br.edu.utfpr.dv.sigeu.service.LoginService;
import br.edu.utfpr.dv.sigeu.util.LoginFilter;

/**
 * Autenticação da API. Usa exatamente o mesmo LoginService e a mesma sessão
 * HTTP da interface JSF.
 */
@Stateless
@Path("/auth")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AuthResource {

    @EJB
    private LoginService loginService;

    @Context
    private HttpServletRequest request;

    @POST
    @Path("/login")
    public Dtos.UserDTO login(Dtos.LoginRequest body) {
	if (body == null || isBlank(body.email) || isBlank(body.password)) {
	    throw new ApiException(400, "Informe e-mail e senha.");
	}

	String email = body.email.trim();

	if (Config.getInstance().isAdminMode() && !"admin".equalsIgnoreCase(email)) {
	    throw new ApiException(503, "Sistema em manutenção. Aguarde os serviços serem restabelecidos.");
	}

	try {
	    Pessoa pessoa = loginService.autentica(email, body.password);

	    if (pessoa == null) {
		throw new ApiException(401, "E-mail não cadastrado ou senha inválida.");
	    }

	    if (!pessoa.getAtivo()) {
		throw new ApiException(403, "Acesso inativado. Informe ao administrador do sistema.");
	    }

	    if (pessoa.getLdapCampus() == null || pessoa.getLdapCampus().trim().length() == 0) {
		pessoa.setLdapCampus("DV");
	    }

	    Campus campus = pessoa.getIdCampus();

	    HttpSession session = request.getSession(true);

	    /*
	     * Evita session fixation: mantém os atributos, mas troca o ID da
	     * sessão no momento do login.
	     */
	    try {
		request.changeSessionId();
	    } catch (IllegalStateException e) {
		// Sessão recém-criada em alguns containers; não é um erro.
	    }

	    session.setAttribute(LoginFilter.SESSION_EMAIL_LOGIN, pessoa.getEmail());
	    session.setAttribute(LoginFilter.SESSION_PESSOA_LOGIN, pessoa);
	    session.setAttribute(LoginFilter.SESSION_CAMPUS, campus);

	    boolean permiteRecorrente = SessionSupport.permiteReservaRecorrente(pessoa);
	    boolean permiteAlterarEmailsNotificacao = SessionSupport.permiteAlterarEmailsNotificacao(pessoa);
	    session.setAttribute(SessionSupport.SESSION_PERMITE_RESERVA_RECORRENTE, Boolean.valueOf(permiteRecorrente));
	    session.setAttribute(SessionSupport.SESSION_PERMITE_ALTERAR_EMAILS_NOTIFICACAO, Boolean.valueOf(permiteAlterarEmailsNotificacao));

	    return DtoMapper.user(pessoa, permiteRecorrente, permiteAlterarEmailsNotificacao);
	} catch (ApiException e) {
	    throw e;
	} catch (CommunicationException e) {
	    throw new ApiException(503, "Erro de comunicação com o servidor LDAP. Informe ao administrador do sistema.", e);
	} catch (NamingException e) {
	    throw new ApiException(401, "E-mail não cadastrado ou senha inválida.", e);
	} catch (ServidorLdapNaoCadastradoException e) {
	    throw new ApiException(400, "Servidor de autenticação não cadastrado para o endereço informado.", e);
	} catch (UsuarioDesativadoException e) {
	    throw new ApiException(403, "Usuário não autorizado. Entre em contato com o administrador do sistema.", e);
	} catch (Exception e) {
	    throw new ApiException(500, "Ocorreu um erro ao tentar comunicar com o servidor de autenticação.", e);
	}
    }

    @GET
    @Path("/me")
    public Dtos.UserDTO me() {
	Pessoa pessoa = SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	Boolean permite = null;
	Boolean permiteEmails = null;
	HttpSession session = request.getSession(false);
	if (session != null) {
	    Object value = session.getAttribute(SessionSupport.SESSION_PERMITE_RESERVA_RECORRENTE);
	    if (value instanceof Boolean) {
		permite = (Boolean) value;
	    }
	    Object valueEmails = session.getAttribute(SessionSupport.SESSION_PERMITE_ALTERAR_EMAILS_NOTIFICACAO);
	    if (valueEmails instanceof Boolean) {
		permiteEmails = (Boolean) valueEmails;
	    }
	}

	boolean permiteRecorrente = permite == null ? SessionSupport.permiteReservaRecorrente(pessoa) : permite.booleanValue();
	boolean permiteAlterarEmailsNotificacao = permiteEmails == null ? SessionSupport.permiteAlterarEmailsNotificacao(pessoa) : permiteEmails.booleanValue();

	/*
	 * Garante que o DTO use o campus da sessão mesmo se a entidade Pessoa
	 * tiver vindo de uma sessão antiga da interface JSF.
	 */
	Dtos.UserDTO dto = DtoMapper.user(pessoa, permiteRecorrente, permiteAlterarEmailsNotificacao);
	if (dto != null) {
	    dto.campus = DtoMapper.campus(campus);
	}
	return dto;
    }

    @GET
    @Path("/config")
    public Dtos.ConfigDTO config() {
	Dtos.ConfigDTO dto = new Dtos.ConfigDTO();
	dto.debugMode = Config.getInstance().isDebugMode();
	return dto;
    }

    @POST
    @Path("/logout")
    public Dtos.MessageResponse logout() {
	HttpSession session = request.getSession(false);
	if (session != null) {
	    session.invalidate();
	}
	return new Dtos.MessageResponse("Sessão encerrada.");
    }

    private static boolean isBlank(String value) {
	return value == null || value.trim().length() == 0;
    }
}
