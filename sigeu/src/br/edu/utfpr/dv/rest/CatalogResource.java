package br.edu.utfpr.dv.rest;

import java.util.ArrayList;
import java.util.List;

import javax.ejb.EJB;
import javax.ejb.Stateless;
import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;

import br.edu.utfpr.dv.sigeu.entities.Campus;
import br.edu.utfpr.dv.sigeu.entities.CategoriaItemReserva;
import br.edu.utfpr.dv.sigeu.entities.ItemReserva;
import br.edu.utfpr.dv.sigeu.entities.PeriodoLetivo;
import br.edu.utfpr.dv.sigeu.entities.Pessoa;
import br.edu.utfpr.dv.sigeu.entities.TipoReserva;
import br.edu.utfpr.dv.sigeu.enumeration.StatusReserva;
import br.edu.utfpr.dv.sigeu.service.CategoriaItemReservaService;
import br.edu.utfpr.dv.sigeu.service.ItemReservaService;
import br.edu.utfpr.dv.sigeu.service.PeriodoLetivoService;
import br.edu.utfpr.dv.sigeu.service.PessoaService;
import br.edu.utfpr.dv.sigeu.service.TipoReservaService;

/**
 * Dados de apoio para os formulários da interface React.
 */
@Stateless
@Path("/catalog")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class CatalogResource {

    @EJB
    private CategoriaItemReservaService categoriaService;

    @EJB
    private ItemReservaService itemService;

    @EJB
    private TipoReservaService tipoReservaService;

    @EJB
    private PeriodoLetivoService periodoLetivoService;

    @EJB
    private PessoaService pessoaService;

    @Context
    private HttpServletRequest request;

    @GET
    @Path("/campus")
    public Dtos.CampusDTO campus() {
	return DtoMapper.campus(SessionSupport.campus(request));
    }

    @GET
    @Path("/categories")
    public List<Dtos.CategoryDTO> categories() throws Exception {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<Dtos.CategoryDTO> result = new ArrayList<Dtos.CategoryDTO>();
	for (CategoriaItemReserva categoria : categoriaService.pesquisar(campus, null, Boolean.TRUE)) {
	    result.add(DtoMapper.category(categoria));
	}
	return result;
    }

    @GET
    @Path("/items")
    public List<Dtos.ItemDTO> items(@QueryParam("categoryId") Integer categoryId, @QueryParam("q") String q) throws Exception {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	CategoriaItemReserva categoria = null;
	if (categoryId != null) {
	    categoria = categoriaService.encontrePorId(categoryId);
	    if (categoria == null) {
		throw new ApiException(404, "Categoria não encontrada.");
	    }
	    if (categoria.getIdCampus() == null || !campus.getIdCampus().equals(categoria.getIdCampus().getIdCampus())) {
		throw new ApiException(403, "Categoria de outro campus.");
	    }
	}

	List<Dtos.ItemDTO> result = new ArrayList<Dtos.ItemDTO>();
	for (ItemReserva item : itemService.pesquisar(campus, categoria, q, Boolean.TRUE)) {
	    result.add(DtoMapper.item(item));
	}
	return result;
    }

    @GET
    @Path("/reservation-types")
    public List<Dtos.TypeDTO> reservationTypes() throws Exception {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<Dtos.TypeDTO> result = new ArrayList<Dtos.TypeDTO>();
	for (TipoReserva tipo : tipoReservaService.pesquisar(campus, null, Boolean.TRUE)) {
	    result.add(DtoMapper.type(tipo));
	}
	return result;
    }

    @GET
    @Path("/periods")
    public List<Dtos.PeriodDTO> periods() throws Exception {
	SessionSupport.pessoa(request);
	Campus campus = SessionSupport.campus(request);

	List<Dtos.PeriodDTO> result = new ArrayList<Dtos.PeriodDTO>();
	for (PeriodoLetivo periodo : periodoLetivoService.pesquisar(campus)) {
	    result.add(DtoMapper.period(periodo));
	}
	return result;
    }

    @GET
    @Path("/people")
    public List<Dtos.PersonDTO> people(@QueryParam("q") String q) throws Exception {
	Pessoa login = SessionSupport.pessoa(request);
	SessionSupport.requireAdmin(login);
	Campus campus = SessionSupport.campus(request);

	String query = q == null ? null : q.trim();
	List<Dtos.PersonDTO> result = new ArrayList<Dtos.PersonDTO>();
	List<Pessoa> pessoas = pessoaService.pesquisar(campus, query, true, 20);
	if (pessoas != null) {
	    for (Pessoa pessoa : pessoas) {
		result.add(DtoMapper.person(pessoa));
	    }
	}
	return result;
    }

    @GET
    @Path("/statuses")
    public List<Dtos.StatusDTO> statuses() {
	List<Dtos.StatusDTO> result = new ArrayList<Dtos.StatusDTO>();
	for (StatusReserva status : StatusReserva.values()) {
	    result.add(new Dtos.StatusDTO(String.valueOf(status.getStatus()), status.getDescricao()));
	}
	return result;
    }
}
