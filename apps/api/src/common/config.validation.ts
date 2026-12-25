export function validateEnvironment(config: Record<string, unknown>) {
  const env = config as Record<string, string | undefined>;
  const errors: string[] = [];
  const isProd = env.NODE_ENV === 'production';
  const access = String(env.JWT_ACCESS_SECRET || '');
  const refresh = String(env.JWT_REFRESH_SECRET || '');
  const dbUrl = String(env.DATABASE_URL || '');

  if (!dbUrl) errors.push('DATABASE_URL is required');
  if (!access) errors.push('JWT_ACCESS_SECRET is required');
  else if (access.length < 32) errors.push('JWT_ACCESS_SECRET must be at least 32 characters');
  if (!refresh) errors.push('JWT_REFRESH_SECRET is required');
  else if (refresh.length < 32) errors.push('JWT_REFRESH_SECRET must be at least 32 characters');
  if (access && refresh && access === refresh) errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');

  const placeholder = /replace-me|change-me|changeme|your-secret|secret-here/i;
  if (isProd) {
    if (placeholder.test(access) || placeholder.test(refresh)) errors.push('JWT secrets must not use placeholder values in production');
    const key = String(env.INTEGRATION_ENCRYPTION_KEY || '');
    if (!/^[a-fA-F0-9]{64}$/.test(key)) errors.push('INTEGRATION_ENCRYPTION_KEY must be 32 random bytes encoded as 64 hexadecimal characters in production');
    for (const name of ['API_PUBLIC_URL', 'APP_PUBLIC_URL']) {
      const value = String(env[name] || '');
      if (!value) errors.push(`${name} is required in production`);
      else {
        try {
          const url = new URL(value);
          if (url.protocol !== 'https:') errors.push(`${name} must use HTTPS in production`);
        } catch { errors.push(`${name} must be a valid URL`); }
      }
    }
  } else if (env.INTEGRATION_ENCRYPTION_KEY && !/^[a-fA-F0-9]{64}$/.test(String(env.INTEGRATION_ENCRYPTION_KEY))) {
    errors.push('INTEGRATION_ENCRYPTION_KEY must be 64 hexadecimal characters when set');
  }

  const port = Number(env.API_PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('API_PORT must be a valid TCP port');
  if (env.COOKIE_SECURE !== undefined && !['true', 'false'].includes(String(env.COOKIE_SECURE))) errors.push('COOKIE_SECURE must be true or false');

  if (errors.length) throw new Error('Invalid environment configuration:\n- ' + errors.join('\n- '));
  return config;
}

export function allowedCorsOrigins() {
  const configured = String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map(value => value.trim().replace(/\/$/, ''))
    .filter(Boolean);
  if (process.env.APP_PUBLIC_URL) configured.push(process.env.APP_PUBLIC_URL.trim().replace(/\/$/, ''));
  if (process.env.NODE_ENV !== 'production') {
    configured.push('http://localhost:3000', 'http://localhost:4200', 'http://127.0.0.1:3000', 'http://127.0.0.1:4200');
  }
  return [...new Set(configured)];
}
