# One container for the online test server: the Go API and the Next.js web app,
# with the web app proxying /api/v1 and /uploads to the API. One host means the
# auth cookie is first-party and there is a single URL for the browser and the
# mobile apps alike. Build from the repo root:
#   docker build -f deploy/Dockerfile .

# --- API ---------------------------------------------------------------------
FROM golang:1.22-alpine AS api
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/petcomm-api ./cmd/api

# --- Web ---------------------------------------------------------------------
FROM node:22-alpine AS web
WORKDIR /src
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Baked in at build time: the browser calls the API on this same origin, and the
# rewrites in next.config.mjs forward to the API inside the container.
ENV NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_API_URL=/api/v1 \
    API_ORIGIN=http://127.0.0.1:8081 \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Run ---------------------------------------------------------------------
FROM node:22-alpine
# Alpine already ships the CA bundle (ca-certificates-bundle) the API needs for HTTPS.
WORKDIR /app
COPY --from=api /out/petcomm-api /app/petcomm-api
COPY --from=web /src/.next/standalone ./
COPY --from=web /src/.next/static ./.next/static
COPY deploy/start.sh /app/start.sh
ENV NODE_ENV=production \
    GIN_MODE=release \
    API_ORIGIN=http://127.0.0.1:8081 \
    API_PORT=8081 \
    HOSTNAME=0.0.0.0 \
    PORT=10000 \
    UPLOAD_DIR=/app/data/uploads \
    NEXT_TELEMETRY_DISABLED=1
EXPOSE 10000
CMD ["/bin/sh", "/app/start.sh"]
