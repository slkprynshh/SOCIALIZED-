import { z } from 'zod';

const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174,http://localhost:4173'),
  DATABASE_URL: z.string().optional().default(''),
  STORE_MODE: z.enum(['auto', 'postgres', 'dev-memory', 'dev-file']).default('auto'),
  DEV_STORE_FILE: z.string().optional().default(''),
  ALLOW_MOCK_AUTH_IN_DEV: z.coerce.boolean().default(false),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev_only_styliq_jwt_secret_change_in_production_2026'),
  JWT_ISSUER: z.string().default('styliq-api'),
  JWT_AUDIENCE: z.string().default('styliq-web'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  MAX_IMAGE_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MAX_VIDEO_UPLOAD_BYTES: z.coerce.number().int().positive().default(80 * 1024 * 1024),
  STORAGE_MODE: z.enum(['local-dev', 'r2', 'cloudinary']).default('local-dev'),
  R2_ENDPOINT: z.string().optional().default(''),
  R2_BUCKET: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
});

const parsed = ServerEnvSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid backend environment configuration: ${parsed.error.message}`);
}

export const serverEnv = parsed.data;
export const isProduction = serverEnv.NODE_ENV === 'production';
export const hasPostgres = serverEnv.DATABASE_URL.trim().length > 0;
export const hasSupabaseAuth = Boolean(
  serverEnv.SUPABASE_URL.trim() && serverEnv.SUPABASE_ANON_KEY.trim(),
);
export const hasR2Credentials =
  serverEnv.STORAGE_MODE === 'r2' &&
  Boolean(
    serverEnv.R2_ENDPOINT &&
      serverEnv.R2_BUCKET &&
      serverEnv.R2_ACCESS_KEY_ID &&
      serverEnv.R2_SECRET_ACCESS_KEY,
  );
export const hasCloudinaryCredentials = Boolean(
  serverEnv.CLOUDINARY_CLOUD_NAME.trim() &&
    serverEnv.CLOUDINARY_API_KEY.trim() &&
    serverEnv.CLOUDINARY_API_SECRET.trim(),
);

export const allowedCorsOrigins = serverEnv.CORS_ALLOWED_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

/**
 * Fail-fast production startup guard: refuses to start in production with
 * in-memory storage, mock authentication, default JWT secret, or missing DB/Auth.
 */
export function assertProductionConfig(envInput = process.env): void {
  if (envInput.NODE_ENV !== 'production') return;

  const issues: string[] = [];
  if (!envInput.DATABASE_URL || !envInput.DATABASE_URL.trim()) {
    issues.push('DATABASE_URL is required in production (in-memory store is forbidden).');
  }
  if (envInput.STORE_MODE === 'dev-memory' || envInput.STORE_MODE === 'dev-file') {
    issues.push('STORE_MODE cannot be dev-memory or dev-file in production.');
  }
  if (envInput.ALLOW_MOCK_AUTH_IN_DEV === 'true') {
    issues.push('ALLOW_MOCK_AUTH_IN_DEV cannot be enabled in production.');
  }
  if (
    !envInput.JWT_SECRET ||
    envInput.JWT_SECRET.startsWith('dev_only_') ||
    envInput.JWT_SECRET.length < 32
  ) {
    issues.push('A strong JWT_SECRET (>= 32 chars, non-default) is required in production.');
  }
  if (!envInput.SUPABASE_URL || !envInput.SUPABASE_ANON_KEY) {
    issues.push('SUPABASE_URL and SUPABASE_ANON_KEY are required in production.');
  }
  if (envInput.STORAGE_MODE !== 'r2' && envInput.STORAGE_MODE !== 'cloudinary') {
    issues.push('STORAGE_MODE must be r2 or cloudinary (not local-dev) in production.');
  }
  if (
    envInput.STORAGE_MODE === 'cloudinary' &&
    (!envInput.CLOUDINARY_CLOUD_NAME ||
      !envInput.CLOUDINARY_API_KEY ||
      !envInput.CLOUDINARY_API_SECRET)
  ) {
    issues.push(
      'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required when STORAGE_MODE=cloudinary.',
    );
  }

  if (issues.length > 0) {
    throw new Error(`Refusing to start STYLIQ API in production:\n- ${issues.join('\n- ')}`);
  }
}
