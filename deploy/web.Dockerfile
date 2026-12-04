# Imagen que sirve la web ya compilada y reparte /api entre las instancias del API.
# Se construye desde la raíz del repositorio.
FROM node:22-alpine AS frontend
# Pública del API con que la web cifra lo que manda y recibe.
ARG PAYLOAD_PUBLIC_KEY
ENV NG_APP_PAYLOAD_PUBLIC_KEY=$PAYLOAD_PUBLIC_KEY
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Web y API comparten dominio, así que la ruta relativa basta.
ENV NG_APP_API_URL=/api
# Responsable que aparece en los Términos y en el Aviso de Privacidad.
ARG LEGAL_NAME
ARG LEGAL_ADDRESS
ARG LEGAL_EMAIL
ARG LEGAL_JURISDICTION
ENV NG_APP_LEGAL_NAME=$LEGAL_NAME NG_APP_LEGAL_ADDRESS=$LEGAL_ADDRESS NG_APP_LEGAL_EMAIL=$LEGAL_EMAIL NG_APP_LEGAL_JURISDICTION=$LEGAL_JURISDICTION
RUN npm run build
COPY deploy/precompress.mjs /tmp/precompress.mjs
RUN node /tmp/precompress.mjs dist/frontend/browser

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=frontend /app/dist/frontend/browser /srv/web
