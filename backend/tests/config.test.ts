const originalEnvironment = process.env;

describe('COOKIE_SECURE configuration', () => {
  beforeEach(() => {
    process.env = {
      ...originalEnvironment,
      NODE_ENV: 'production',
      PORT: '3000',
      DATABASE_URL: 'postgres://kotoduo:password@localhost/kotoduo',
      MONGODB_URI: 'mongodb://localhost/kotoduo_audit',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      FRONTEND_ORIGIN: 'http://localhost:5173'
    };
    delete process.env.COOKIE_SECURE;
    jest.resetModules();
  });

  afterEach(() => {
    process.env = originalEnvironment;
    jest.resetModules();
  });

  test('defaults to secure cookies in production', async () => {
    const { config } = await import('../src/config');
    expect(config.COOKIE_SECURE).toBe(true);
  });

  test('allows an explicit temporary HTTP override', async () => {
    process.env.COOKIE_SECURE = 'false';
    jest.resetModules();

    const { config } = await import('../src/config');
    expect(config.COOKIE_SECURE).toBe(false);
  });

  test('rejects values other than true or false', async () => {
    process.env.COOKIE_SECURE = 'no';
    jest.resetModules();

    await expect(import('../src/config')).rejects.toThrow();
  });
});
