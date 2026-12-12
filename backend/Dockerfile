FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

RUN apk add --no-cache ca-certificates curl \
  && update-ca-certificates \
  && curl --fail --silent --show-error --location \
    https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem \
    --output /app/rds-global-bundle.pem \
  && apk del curl
ENV DATABASE_SSL_CA_FILE=/app/rds-global-bundle.pem

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --chown=node:node src/ ./src/
COPY --chown=node:node db/ ./db/
COPY --chown=node:node scripts/ ./scripts/

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/bootstrap.js"]
