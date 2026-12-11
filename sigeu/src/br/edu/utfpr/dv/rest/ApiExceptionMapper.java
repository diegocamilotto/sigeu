package br.edu.utfpr.dv.rest;

import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;
import java.util.logging.Level;
import java.util.logging.Logger;

import javax.ws.rs.WebApplicationException;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import javax.ws.rs.ext.ExceptionMapper;
import javax.ws.rs.ext.Provider;

/**
 * Converte exceções em respostas JSON padronizadas, sem expor stack traces.
 *
 * Os resources são EJBs, portanto o container pode embrulhar as exceções de
 * negócio em {@link javax.ejb.EJBException}. A cadeia de causas é percorrida
 * para recuperar o status HTTP original.
 */
@Provider
public class ApiExceptionMapper implements ExceptionMapper<Throwable> {

    private static final Logger LOG = Logger.getLogger(ApiExceptionMapper.class.getName());

    @Override
    public Response toResponse(Throwable exception) {
	Throwable found = unwrap(exception);

	if (found instanceof ApiException) {
	    ApiException api = (ApiException) found;
	    return response(api.getStatus(), api.getMessage());
	}

	if (found instanceof WebApplicationException) {
	    WebApplicationException web = (WebApplicationException) found;
	    Response original = web.getResponse();
	    int status = original == null ? 500 : original.getStatus();
	    return response(status, web.getMessage());
	}

	LOG.log(Level.SEVERE, "Erro não tratado na API REST", exception);
	return response(500, "Erro interno ao processar a requisição.");
    }

    /**
     * Percorre a cadeia de causas procurando a exceção original da API.
     */
    private Throwable unwrap(Throwable exception) {
	Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<Throwable, Boolean>());
	Throwable current = exception;

	while (current != null && visited.add(current)) {
	    if (current instanceof ApiException) {
		return current;
	    }

	    /*
	     * WebApplicationException já traz a resposta HTTP correta. Só é
	     * considerada depois de ApiException, que tem prioridade.
	     */
	    if (current instanceof WebApplicationException) {
		return current;
	    }

	    Throwable cause = current.getCause();
	    if (cause == null || cause == current) {
		break;
	    }
	    current = cause;
	}

	return exception;
    }

    private Response response(int status, String message) {
	String text = message == null || message.trim().length() == 0 ? "Erro ao processar a requisição." : message;
	return Response.status(status).entity(new Dtos.ErrorResponse(text)).type(MediaType.APPLICATION_JSON).build();
    }
}
