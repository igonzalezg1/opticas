# Imagen que sirve la web ya compilada y reparte /api entre las instancias del API.
# Se construye desde la raíz del repositorio.
FROM node:22-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=frontend /app/dist/frontend/browser /srv/web
