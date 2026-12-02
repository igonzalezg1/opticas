import { validateEnv } from './env.validation';

const valid = {
  JWT_SECRET: 'x'.repeat(32),
  DB_USER: 'postgres',
  DB_NAME: 'nitido',
  PAYLOAD_PRIVATE_KEY: Buffer.alloc(32, 1).toString('base64url'),
};

describe('validateEnv', () => {
  it('acepta una configuración completa', () => {
    expect(validateEnv(valid)).toBe(valid);
  });

  it('enumera todo lo que falta de una vez', () => {
    expect(() => validateEnv({})).toThrow(
      /JWT_SECRET[\s\S]*DB_USER[\s\S]*PAYLOAD_PRIVATE_KEY/,
    );
  });

  it('solo deja borrar el esquema en una base de pruebas', () => {
    expect(() => validateEnv({ ...valid, DB_DROP_SCHEMA: 'true' })).toThrow(
      /DB_DROP_SCHEMA/,
    );
    expect(() =>
      validateEnv({
        ...valid,
        DB_NAME: 'nitido_test',
        DB_DROP_SCHEMA: 'true',
      }),
    ).not.toThrow();
  });

  it('rechaza números y banderas mal escritos', () => {
    expect(() => validateEnv({ ...valid, PORT: 'tres mil' })).toThrow(/PORT/);
    expect(() => validateEnv({ ...valid, SWAGGER_ENABLED: 'si' })).toThrow(
      /SWAGGER_ENABLED/,
    );
  });

  it('exige SMTP y Conekta en producción y duraciones de sesión válidas', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production' })).toThrow(
      /SMTP_HOST[\s\S]*CONEKTA_PRIVATE_KEY/,
    );
    expect(() =>
      validateEnv({
        ...valid,
        NODE_ENV: 'production',
        SMTP_HOST: 'smtp.x',
        CONEKTA_PRIVATE_KEY: 'key_x',
      }),
    ).not.toThrow();
    expect(() => validateEnv({ ...valid, JWT_EXPIRES_IN: '12 horas' })).toThrow(
      /JWT_EXPIRES_IN/,
    );
  });
});
