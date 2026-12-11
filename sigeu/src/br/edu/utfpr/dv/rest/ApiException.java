package br.edu.utfpr.dv.rest;

/**
 * Exceção de negócio da API REST, com o status HTTP correspondente.
 */
public class ApiException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final int status;

    public ApiException(int status, String message) {
	super(message);
	this.status = status;
    }

    public ApiException(int status, String message, Throwable cause) {
	super(message, cause);
	this.status = status;
    }

    public int getStatus() {
	return status;
    }
}
