# Desplegar Ópticas en un servidor

Todo corre con Docker Compose en el mismo servidor que los demás productos de Zelunko, detrás
del proxy `zelunko-edge`:

| Contenedor | Qué hace |
| --- | --- |
| `web` | Caddy: sirve la web ya compilada y reparte `/api` entre las instancias del API. Sin puertos propios: le llega todo desde el proxy de Zelunko |
| `api` ×2 | El API de NestJS. Si una instancia se cae, la otra sigue atendiendo mientras Docker la levanta |

## 1. Antes de empezar

- El servidor ya tiene Docker y el proxy `zelunko-edge` levantado (con la red `zelunko`).
- Un registro DNS tipo `A` de `opticas.zelunko.com` apuntando a la IP del servidor.
- En el `Caddyfile` de `zelunko-edge`, el bloque del subdominio (y recargar el proxy):

  ```
  opticas.zelunko.com {
  	import product opticas-web
  }
  ```

## 2. Bajar el código

```sh
sudo mkdir -p /opt/opticas && sudo chown $USER:$USER /opt/opticas
git clone <URL-DEL-REPOSITORIO> /opt/opticas
cd /opt/opticas/deploy
cp .env.example .env
```

## 3. Levantar

```sh
docker compose up -d --build
docker compose ps
docker compose exec web wget -qO- http://localhost/api/health      # {"status":"ok"}
```

## Operación

| Para | Comando (desde `/opt/opticas/deploy`) |
| --- | --- |
| Ver el estado | `docker compose ps` |
| Ver registros del API | `docker compose logs -f api` |
| Actualizar a la última versión | `git pull && docker compose up -d --build` |
| Cambiar el número de instancias | edita `API_REPLICAS` en `.env` y `docker compose up -d` |
| Apagar todo | `docker compose down` |

## Probar el despliegue en tu computadora

La red `zelunko` la crea el proxy; en local créala a mano y consulta la web desde esa red:

```sh
docker network create zelunko
docker compose up -d --build
docker run --rm --network zelunko alpine wget -qO- http://opticas-web/api/health
```
