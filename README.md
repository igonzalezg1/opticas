# Ópticas

Sistema para ópticas. Un producto de Zelunko, con la misma forma de trabajo y despliegue que
MyColumn, Inkify y RentaFácil.

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `backend/` | API | NestJS 11 |
| `frontend/` | La web | Angular 22 (standalone, signals) + Tailwind 4 |
| `mobile/` | La app de iOS y Android | React Native 0.87 |
| `deploy/` | Despliegue en el servidor de Zelunko | Docker Compose + Caddy |

## Arrancar en local

Requisitos: Node 22+ y, para la app, Xcode / Android Studio.

```sh
npm install                 # instala backend, frontend y mobile
npm run dev                 # API (3000), web (4200) y Metro
npm run ios                 # o: npm run android
```

- API: `http://localhost:3000/api/health`
- Web: `http://localhost:4200` (redirige `/api` al API)

En iOS, la primera vez: `cd mobile/ios && bundle install && bundle exec pod install`.

## Pruebas

```sh
npm test
npm run lint
```

## Desplegar

Ver [`deploy/README.md`](deploy/README.md).
