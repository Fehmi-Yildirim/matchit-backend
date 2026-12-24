export type EnvironmentVariables = Record<string, unknown>;

const PLACEHOLDER_SECRET_PATTERN =
  /replace-with|change-me|your-secret|secret-key|example/i;

function requireNonEmptyString(
  config: EnvironmentVariables,
  key: string,
): string {
  const value = config[key];

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Environment variable ${key} must be defined`);
  }

  return value.trim();
}

function readPositiveInteger(
  config: EnvironmentVariables,
  key: string,
  defaultValue: number,
): number {
  const value = config[key];

  if (value === undefined) {
    return defaultValue;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive safe integer`);
  }

  return parsed;
}

function validateDatabaseUrl(value: string): void {
  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }

  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !parsed.hostname ||
    parsed.pathname.length <= 1
  ) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }
}

function validateCorsOrigin(value: string, production: boolean): void {
  const origins = value.split(',').map((origin) => origin.trim());

  if (origins.some((origin) => origin.length === 0)) {
    throw new Error('CORS_ORIGIN contains an empty origin');
  }

  for (const origin of origins) {
    let parsed: URL;

    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGIN must contain valid HTTP(S) origins');
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== origin.replace(/\/$/, '')
    ) {
      throw new Error('CORS_ORIGIN must contain valid HTTP(S) origins');
    }

    if (
      production &&
      ['localhost', '127.0.0.1', '::1'].includes(
        parsed.hostname.replace(/^\[|\]$/g, ''),
      )
    ) {
      throw new Error('CORS_ORIGIN must not use localhost in production');
    }
  }
}

function validateCvMaxFileSize(config: EnvironmentVariables): number {
  const value = config.CV_MAX_FILE_SIZE_BYTES;

  if (value === undefined) {
    return 10 * 1024 * 1024;
  }

  const size = Number(value);

  if (!Number.isSafeInteger(size) || size <= 0) {
    throw new Error('CV_MAX_FILE_SIZE_BYTES must be a positive safe integer');
  }

  return size;
}

export function validateEnvironment(
  config: EnvironmentVariables,
): EnvironmentVariables {
  const nodeEnv = config.NODE_ENV ?? 'development';
  const passwordResetTokenTtlMinutes = readPositiveInteger(
    config,
    'PASSWORD_RESET_TOKEN_TTL_MINUTES',
    30,
  );
  if (
    typeof nodeEnv !== 'string' ||
    !['development', 'test', 'production'].includes(nodeEnv)
  ) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const production = nodeEnv === 'production';

  const databaseUrl = requireNonEmptyString(config, 'DATABASE_URL');
  validateDatabaseUrl(databaseUrl);

  const jwtSecret = requireNonEmptyString(config, 'JWT_SECRET');

  if (PLACEHOLDER_SECRET_PATTERN.test(jwtSecret)) {
    throw new Error('JWT_SECRET must not be a placeholder value');
  }

  if (production && Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes in production');
  }

  if (config.PORT !== undefined) {
    const port = Number(config.PORT);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('PORT must be an integer between 1 and 65535');
    }
  }

  const corsOrigin = config.CORS_ORIGIN;

  if (production && typeof corsOrigin !== 'string') {
    throw new Error('CORS_ORIGIN must be defined in production');
  }

  if (corsOrigin !== undefined) {
    if (typeof corsOrigin !== 'string' || corsOrigin.trim() === '') {
      throw new Error('CORS_ORIGIN must not be empty when defined');
    }

    validateCorsOrigin(corsOrigin, production);
  }

  const cvMaxFileSizeBytes = validateCvMaxFileSize(config);

  const authLoginTtlMs = readPositiveInteger(
    config,
    'AUTH_LOGIN_TTL_MS',
    60_000,
  );
  const authLoginLimit = readPositiveInteger(config, 'AUTH_LOGIN_LIMIT', 5);
  const authRegisterTtlMs = readPositiveInteger(
    config,
    'AUTH_REGISTER_TTL_MS',
    60_000,
  );
  const authRegisterLimit = readPositiveInteger(
    config,
    'AUTH_REGISTER_LIMIT',
    3,
  );

  const authForgotPasswordTtlMs = readPositiveInteger(
    config,
    'AUTH_FORGOT_PASSWORD_TTL_MS',
    15 * 60_000,
  );
  const authForgotPasswordLimit = readPositiveInteger(
    config,
    'AUTH_FORGOT_PASSWORD_LIMIT',
    5,
  );
  const authResetPasswordTtlMs = readPositiveInteger(
    config,
    'AUTH_RESET_PASSWORD_TTL_MS',
    15 * 60_000,
  );
  const authResetPasswordLimit = readPositiveInteger(
    config,
    'AUTH_RESET_PASSWORD_LIMIT',
    10,
  );

  const contactSubmissionTtlMs = readPositiveInteger(
    config,
    'CONTACT_SUBMISSION_TTL_MS',
    15 * 60_000,
  );
  const contactSubmissionLimit = readPositiveInteger(
    config,
    'CONTACT_SUBMISSION_LIMIT',
    5,
  );

  return {
    ...config,
    NODE_ENV: nodeEnv,
    CV_MAX_FILE_SIZE_BYTES: cvMaxFileSizeBytes,
    AUTH_LOGIN_TTL_MS: authLoginTtlMs,
    AUTH_LOGIN_LIMIT: authLoginLimit,
    AUTH_REGISTER_TTL_MS: authRegisterTtlMs,
    AUTH_REGISTER_LIMIT: authRegisterLimit,
    AUTH_FORGOT_PASSWORD_TTL_MS: authForgotPasswordTtlMs,
    AUTH_FORGOT_PASSWORD_LIMIT: authForgotPasswordLimit,
    AUTH_RESET_PASSWORD_TTL_MS: authResetPasswordTtlMs,
    AUTH_RESET_PASSWORD_LIMIT: authResetPasswordLimit,
    PASSWORD_RESET_TOKEN_TTL_MINUTES: passwordResetTokenTtlMinutes,
    CONTACT_SUBMISSION_TTL_MS: contactSubmissionTtlMs,
    CONTACT_SUBMISSION_LIMIT: contactSubmissionLimit,
  };
}
