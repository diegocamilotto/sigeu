FROM quay.io/wildfly/wildfly:26.1.1.Final

# Módulo JDBC do PostgreSQL + datasource do SIGEU
USER root
RUN mkdir -p /opt/jboss/wildfly/modules/org/postgres/main
COPY docker/wildfly/module.xml /opt/jboss/wildfly/modules/org/postgres/main/module.xml
ADD https://jdbc.postgresql.org/download/postgresql-42.2.5.jar /opt/jboss/wildfly/modules/org/postgres/main/postgresql-42.2.5.jar
RUN chmod 644 /opt/jboss/wildfly/modules/org/postgres/main/postgresql-42.2.5.jar \
    && chown -R jboss:jboss /opt/jboss/wildfly/modules/org/postgres/main

# Configuração do SIGEU (lida pela aplicação em /etc/sigeu/config.properties)
RUN mkdir -p /etc/sigeu && chown jboss:jboss /etc/sigeu

USER jboss
COPY docker/wildfly/configure-wildfly.cli /tmp/configure-wildfly.cli
RUN /opt/jboss/wildfly/bin/jboss-cli.sh --file=/tmp/configure-wildfly.cli \
    && rm -rf /opt/jboss/wildfly/standalone/configuration/standalone_xml_history/current

# Deploy do WAR (gerado antes por ./scripts/build.sh)
COPY --chown=jboss:jboss sigeu/target/sigeu.war /opt/jboss/wildfly/standalone/deployments/sigeu.war

EXPOSE 8080 9990
CMD ["/opt/jboss/wildfly/bin/standalone.sh", "-b", "0.0.0.0", "-bmanagement", "0.0.0.0"]
