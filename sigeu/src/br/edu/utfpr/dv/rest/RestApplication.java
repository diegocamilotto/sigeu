package br.edu.utfpr.dv.rest;

import java.util.HashSet;
import java.util.Set;

import javax.ws.rs.ApplicationPath;
import javax.ws.rs.core.Application;

/**
 * Publica a API REST em /api, mantendo todas as páginas JSF originais em /.
 */
@ApplicationPath("/api")
public class RestApplication extends Application {

    @Override
    public Set<Class<?>> getClasses() {
	Set<Class<?>> classes = new HashSet<Class<?>>();
	classes.add(AuthResource.class);
	classes.add(CatalogResource.class);
	classes.add(ReservationResource.class);
	classes.add(ApiExceptionMapper.class);
	return classes;
    }
}
