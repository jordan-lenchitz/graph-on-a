FROM grafana/grafana:13.1.0

USER root

RUN if [ -x "$(command -v apk)" ]; then \
        apk add --no-cache nodejs npm prometheus supervisor; \
    else \
        apt-get update && apt-get install -y nodejs npm prometheus supervisor; \
    fi

RUN mkdir -p /tmp/prometheus && chown -R 472:0 /tmp/prometheus && \
    mkdir -p /var/log && chown -R 472:0 /var/log && \
    mkdir -p /etc/prometheus && chown -R 472:0 /etc/prometheus

COPY supervisord.conf /etc/supervisord.conf

COPY prometheus.yml /etc/prometheus/prometheus.yml

WORKDIR /app
COPY metrics-server.js /app/metrics-server.js

ENV GF_AUTH_ANONYMOUS_ENABLED=true
ENV GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer
ENV GF_SECURITY_ALLOW_EMBEDDING=true
ENV GF_SERVER_COOKIE_SAMESITE=none
ENV GF_SERVER_COOKIE_SECURE=true
ENV GF_SECURITY_DISABLE_INITIAL_ADMIN_PASSWORD_CHANGE=true

ENV GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH=/etc/grafana/provisioning/dashboards/json/absurdist.json
# Use a non-VOLUME data path so pre-baked grafana.db persists in the image layer
ENV GF_PATHS_DATA=/opt/grafana/data

COPY provisioning/dashboards/provider.yaml /etc/grafana/provisioning/dashboards/provider.yaml
COPY provisioning/datasources/datasource.yml /etc/grafana/provisioning/datasources/datasource.yml

RUN mkdir -p /etc/grafana/provisioning/dashboards/json /opt/grafana/data && \
    chown -R 472:0 /opt/grafana/data
COPY dashboards/*.json /etc/grafana/provisioning/dashboards/json/

# Pre-bake grafana.db (schema + unified storage migrations) at build time
RUN /run.sh & \
    PID=$!; \
    for i in $(seq 1 60); do \
        if wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then \
            break; \
        fi; \
        sleep 1; \
    done; \
    kill -TERM $PID; \
    wait $PID || true; \
    chown -R 472:0 /opt/grafana/data

EXPOSE 3000 9090 8081

ENTRYPOINT []
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisord.conf"]
