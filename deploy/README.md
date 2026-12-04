# Desplegar Nítido en un servidor

Todo corre con Docker Compose en el mismo servidor que los demás productos de Zelunko, detrás
del proxy `zelunko-edge`:

| Contenedor | Qué hace |
| --- | --- |
| `web` | Caddy: sirve la web ya compilada y reparte `/api` entre las instancias del API. Sin puertos propios: le llega todo desde el proxy de Zelunko |
| `api` ×2 | El API de NestJS. Si una instancia se cae, la otra sigue atendiendo mientras Docker la levanta |
| `prepare` | Corre una vez en cada despliegue: aplica las migraciones y crea el administrador si hay `ADMIN_*` |
| `db` | PostgreSQL 17 |
| `backup` | Respaldo diario de la base; conserva los últimos 7 días |

## 1. Antes de empezar

- El servidor ya tiene Docker y el proxy `zelunko-edge` levantado (con la red `zelunko`).
- Un registro DNS tipo `A` de `nitido.zelunko.com` apuntando a la IP del servidor.
- En el `Caddyfile` de `zelunko-edge`, el bloque del subdominio. Después de `git pull` en
  `/opt/zelunko-edge` hay que **reiniciar** el proxy (`docker compose restart edge`): el archivo
  está montado suelto y un `caddy reload` seguiría leyendo la versión anterior.

  ```
  nitido.zelunko.com {
  	import product nitido-web
  }
  ```

## 2. Bajar el código

```sh
sudo mkdir -p /opt/nitido && sudo chown $USER:$USER /opt/nitido
git clone <URL-DEL-REPOSITORIO> /opt/nitido
cd /opt/nitido/deploy
```

## 3. Configurar

```sh
cp .env.example .env
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"   # copia el valor a .env
echo "JWT_SECRET=$(openssl rand -hex 48)"          # copia el valor a .env
# Par de llaves del cifrado de la información; copia las dos líneas a .env
docker run --rm node:22-alpine node -e "const k=require('crypto').generateKeyPairSync('x25519');console.log('PAYLOAD_PRIVATE_KEY='+k.privateKey.export({format:'der',type:'pkcs8'}).subarray(-32).toString('base64url'));console.log('PAYLOAD_PUBLIC_KEY='+k.publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('base64url'))"
nano .env
```

- `POSTGRES_PASSWORD` y `JWT_SECRET`: **no los cambies después** (la contraseña queda grabada
  en el volumen; cambiar el secreto cierra todas las sesiones).
- `PAYLOAD_PRIVATE_KEY` / `PAYLOAD_PUBLIC_KEY`: si cambias el par hay que reconstruir
  (`--build`) y volver a compilar la app.
- `SIMULATED_SERVICES=true` (como viene): no hace falta Brevo ni Conekta. Los códigos de
  activación y de teléfono son siempre `000000`, los correos y avisos por WhatsApp solo se
  escriben en `docker compose logs api`, y la suscripción se paga con una tarjeta de prueba.
- `SEED_DEMO=true` crea una óptica de demostración para ver el portal y el sistema con datos.

## 4. Levantar

```sh
docker compose up -d --build
docker compose ps
docker compose logs prepare                                         # migraciones aplicadas
docker compose exec web wget -qO- http://localhost/api/health      # {"status":"ok"}
```

## Pasar a servicios reales

1. **Brevo** (correo): en Brevo > SMTP y API > SMTP toma el servidor (`smtp-relay.brevo.com`),
   puerto `587`, usuario y clave SMTP, y llena `SMTP_*` y `MAIL_FROM` (con un remitente
   verificado en Brevo).
2. **Conekta** (suscripción de las ópticas): llena `CONEKTA_PUBLIC_KEY` y `CONEKTA_PRIVATE_KEY`,
   crea los planes (`docker compose run --rm --no-deps api node dist/billing/sync-plans.js`) y
   registra el webhook `https://nitido.zelunko.com/api/webhooks/conekta` (eventos
   `subscription.*`).
3. Pon `SIMULATED_SERVICES=false` y `docker compose up -d`.

Los avisos por WhatsApp/SMS a pacientes (apartados, trabajos listos, recordatorios) todavía no
tienen proveedor: quedan registrados como simulados aun con `SIMULATED_SERVICES=false`.

La facturación (CFDI) está apagada mientras no haya un PAC contratado: no aparece en la web ni en
la app y `/api/invoices` responde 404. Se enciende con `INVOICING_ENABLED=true` en `.env` y con
`INVOICING_ENABLED` en `core/utils/features.ts` de la web y de la app.

## Operación

| Para | Comando (desde `/opt/nitido/deploy`) |
| --- | --- |
| Ver el estado | `docker compose ps` |
| Ver registros del API | `docker compose logs -f api` |
| Actualizar a la última versión | `git pull && docker compose up -d --build` |
| Cambiar el número de instancias | edita `API_REPLICAS` en `.env` y `docker compose up -d` |
| Ver el caché (Redis) | `docker compose exec redis redis-cli info stats \| grep keyspace` |
| Vaciar el caché | `docker compose exec redis redis-cli flushall` |
| Respaldar ahora | `docker compose exec db pg_dump -U nitido nitido \| gzip > respaldo.sql.gz` |
| Apagar todo | `docker compose down` (los datos quedan en el volumen `db-data`) |

## Probar el despliegue en tu computadora

La red `zelunko` la crea el proxy; en local créala a mano y consulta la web desde esa red:

```sh
docker network create zelunko
docker compose up -d --build
docker run --rm --network zelunko alpine wget -qO- http://nitido-web/api/health
```
