FROM debian:13-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl jq xz-utils \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY vendor/ vendor/
COPY src/commander.mjs src/
COPY scripts/install-linux.sh scripts/crc scripts/
RUN CRC_INSTALL_DIR=/opt/crc sh scripts/install-linux.sh

FROM debian:13-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates procps fonts-liberation libasound2t64 libatk-bridge2.0-0t64 \
    libcairo2 libcups2t64 libgbm1 libnss3 libpango-1.0-0 \
    libxcomposite1 libxdamage1 libxfixes3 libxkbcommon0 libxrandr2 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --shell /bin/bash crc \
    && install -d -o crc -g crc /workspace
COPY --from=build /opt/crc/ /opt/crc/
# Desktop Commander writes node:local scratch files beside its package.json.
RUN chown crc:crc /opt/crc/vendor/desktop-commander
COPY config/gateway.linux.example.json /etc/crc/gateway.json
ENV CRC_CONFIG_PATH=/etc/crc/gateway.json CRC_WORKSPACE=/workspace MCP_CLIENT_DOCKER=true
USER crc
WORKDIR /workspace
ENTRYPOINT ["/opt/crc/scripts/crc"]

FROM runtime AS probe
COPY tests/linux-probe/probe.mjs /opt/crc/vendor/supergateway/crc-probe.mjs
ENTRYPOINT ["/opt/crc/node/bin/node", "/opt/crc/vendor/supergateway/crc-probe.mjs"]

FROM runtime AS production
