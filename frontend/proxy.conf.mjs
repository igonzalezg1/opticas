import { loadEnv } from './scripts/env.mjs';

const { API_PROXY_TARGET = 'http://localhost:3000' } = loadEnv();

export default {
  // `ws` deja pasar el WebSocket de las notificaciones en vivo.
  '/api': { target: API_PROXY_TARGET, secure: false, ws: true },
};
