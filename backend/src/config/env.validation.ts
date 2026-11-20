export function validateEnvironment(config: Record<string, unknown>) {
  const uri = config.MONGODB_URI;
  const jwtSecret = config.JWT_SECRET;
  const refreshSecret = config.JWT_REFRESH_SECRET;
  const adminEmail = config.INITIAL_ADMIN_EMAIL;
  const adminPassword = config.INITIAL_ADMIN_PASSWORD;

  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\//i.test(uri) || /[<>]/.test(uri)) {
    throw new Error('MONGODB_URI must be a configured MongoDB connection string');
  }
  for (const [name, value] of [
    ['JWT_SECRET', jwtSecret],
    ['JWT_REFRESH_SECRET', refreshSecret],
  ] as const) {
    if (
      typeof value !== 'string' ||
      value.length < 32 ||
      value.trim() !== value ||
      /^(replace|change|your|<)/i.test(value)
    ) {
      throw new Error(`${name} must be a non-placeholder secret of at least 32 characters`);
    }
  }
  if (jwtSecret === refreshSecret) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  }
  if ((adminEmail && !adminPassword) || (!adminEmail && adminPassword)) {
    throw new Error('Set both INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD to bootstrap an administrator');
  }
  if (
    adminPassword &&
    (typeof adminPassword !== 'string' || adminPassword.length < 12 || !/^(?=.*[A-Za-z])(?=.*\d).+$/.test(adminPassword))
  ) {
    throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters and include a letter and a number');
  }
  if (
    adminEmail &&
    (typeof adminEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim()))
  ) {
    throw new Error('INITIAL_ADMIN_EMAIL must be a valid email address');
  }

  return {
    ...config,
    MONGODB_URI: uri,
    JWT_SECRET: jwtSecret,
    JWT_REFRESH_SECRET: refreshSecret,
    ...(typeof adminEmail === 'string' ? { INITIAL_ADMIN_EMAIL: adminEmail.trim().toLowerCase() } : {}),
  };
}
