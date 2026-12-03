// Corre antes de cargar los módulos de cada prueba e2e: `ConfigModule` lee el entorno al importarse.
// Base propia de pruebas: se borra y se vuelve a crear en cada corrida.
Object.assign(process.env, {
  DB_NAME: process.env.E2E_DB_NAME || 'nitido_test',
  DB_SYNCHRONIZE: 'true',
  DB_DROP_SCHEMA: 'true',
  PAYLOAD_ENCRYPTION_REQUIRED: 'false',
  SMTP_HOST: '',
  JWT_SECRET: process.env.JWT_SECRET || 'x'.repeat(48),
  SIMULATED_SERVICES: 'true',
  INVOICING_ENABLED: 'true',
  CONEKTA_PUBLIC_KEY: 'key_pruebas',
});
