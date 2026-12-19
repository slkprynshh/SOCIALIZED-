const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'authorization',
  'secret',
  'r2_secret_access_key',
  'database_url',
]);

function redact(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redact);
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = typeof val === 'object' ? redact(val) : val;
    }
  }
  return out;
}

export const logger = {
  info(msg: string, meta?: Record<string, unknown>): void {
    console.log(
      JSON.stringify({
        level: 'info',
        ts: new Date().toISOString(),
        msg,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      }),
    );
  },
  warn(msg: string, meta?: Record<string, unknown>): void {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        msg,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      }),
    );
  },
  error(msg: string, meta?: Record<string, unknown>): void {
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        msg,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      }),
    );
  },
};
