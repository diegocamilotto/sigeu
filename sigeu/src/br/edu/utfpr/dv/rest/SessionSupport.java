package br.edu.utfpr.dv.rest;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpSession;

import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.Direito;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.util.LoginFilter;

/**
 * Reaproveita a mesma sessão HTTP da interface JSF. Assim, o login feito na
 * interface nova também vale para a antiga (e vice-versa).
 */
public final class SessionSupport {

    public static final String SESSION_PERMITE_RESERVA_RECORRENTE = "api_permite_reserva_recorrente";
    public static final String SESSION_PERMITE_ALTERAR_EMAILS_NOTIFICACAO = "api_permite_alterar_emails_notificacao";

    private SessionSupport() {
    }

    public static HttpSession session(HttpServletRequest request, boolean create) {
	return request.getSession(create);
    }

    public static Pessoa pessoa(HttpServletRequest request) {
	HttpSession session = request.getSession(false);
	Object value = session == null ? null : session.getAttribute(LoginFilter.SESSION_PESSOA_LOGIN);
	if (!(value instanceof Pessoa)) {
	    throw new ApiException(401, "Sessão expirada. Faça login novamente.");
	}
	return (Pessoa) value;
    }

    public static Campus campus(HttpServletRequest request) {
	HttpSession session = request.getSession(false);
	Object value = session == null ? null : session.getAttribute(LoginFilter.SESSION_CAMPUS);
	if (value instanceof Campus) {
	    return (Campus) value;
	}

	Pessoa pessoa = pessoa(request);
	Campus campus = pessoa.getIdCampus();
	if (campus == null) {
	    throw new ApiException(400, "Campus do usuário não encontrado.");
	}
	return campus;
    }

    public static void requireAdmin(Pessoa pessoa) {
	if (pessoa == null || !pessoa.getAdmin()) {
	    throw new ApiException(403, "Acesso restrito a administradores.");
	}
    }

    public static boolean permiteReservaRecorrente(Pessoa pessoa) {
	return possuiDireito(pessoa, "RESERVA_SEMANAL");
    }

    public static boolean permiteAlterarEmailsNotificacao(Pessoa pessoa) {
	return possuiDireito(pessoa, "ALTERAR_EMAILS_NOTIFICACAO");
    }

    private static boolean possuiDireito(Pessoa pessoa, String processo) {
	if (pessoa == null || pessoa.getDireitoList() == null) {
	    return false;
	}

	for (Direito direito : pessoa.getDireitoList()) {
	    if (processo.equals(direito.getProcesso())) {
		return direito.isAutoriza();
	    }
	}

	return false;
    }
}
