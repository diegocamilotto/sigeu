package br.edu.utfpr.dv.sigeu.util;

import java.io.IOException;

import javax.servlet.Filter;
import javax.servlet.FilterChain;
import javax.servlet.FilterConfig;
import javax.servlet.ServletException;
import javax.servlet.ServletRequest;
import javax.servlet.ServletResponse;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

/**
 * Permite que a interface SPA (React em /app) use URLs amigáveis (HTML5
 * History API). Requisições sem extensão são encaminhadas para o index.html
 * da SPA; arquivos estáticos (com extensão) seguem para o servlet padrão.
 */
public class SpaFilter implements Filter {

    private static final String[] APP_PATHS = { "/app" };

    @Override
    public void destroy() {

    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
	    throws IOException, ServletException {

	HttpServletRequest requestHttp = (HttpServletRequest) request;

	if (!"GET".equalsIgnoreCase(requestHttp.getMethod())) {
	    chain.doFilter(request, response);
	    return;
	}

	String contextPath = requestHttp.getContextPath();
	String uri = requestHttp.getRequestURI();
	String path = uri.substring(contextPath.length());

	String appPath = null;
	for (String candidate : APP_PATHS) {
	    if (path.equals(candidate) || path.startsWith(candidate + "/")) {
		appPath = candidate;
		break;
	    }
	}

	if (appPath == null) {
	    chain.doFilter(request, response);
	    return;
	}

	if (path.equals(appPath) || path.equals(appPath + "/")) {
	    requestHttp.getRequestDispatcher(appPath + "/index.html").forward(request, response);
	    return;
	}

	String relativePath = path.substring((appPath + "/").length());
	int lastSlash = relativePath.lastIndexOf('/');
	String lastSegment = lastSlash >= 0 ? relativePath.substring(lastSlash + 1) : relativePath;

	// Arquivos reais (JS, CSS, imagens, fontes) devem ser servidos normalmente.
	if (lastSegment.contains(".")) {
	    chain.doFilter(request, response);
	    return;
	}

	// Rotas da SPA: devolve o HTML e deixa o roteamento para o navegador.
	requestHttp.getRequestDispatcher(appPath + "/index.html").forward(request, response);
    }

    @Override
    public void init(FilterConfig filterConfig) throws ServletException {

    }
}
