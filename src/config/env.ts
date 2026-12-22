import { z } from 'zod';

const EnvSchema = z.object({
  VITE_API_BASE_URL: z.string().optional().default(''),
  VITE_APP_NAME: z.string().min(1).default('Project X'),
  VITE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
});

const parsed = EnvSchema.safeParse({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_ENV: import.meta.env.VITE_ENV,
});

export const env = parsed.success
  ? parsed.data
  : {
      VITE_API_BASE_URL: '',
      VITE_APP_NAME: 'Project X',
      VITE_ENV: 'development' as const,
    };

export const isMockBackend = env.VITE_API_BASE_URL.trim().length === 0;

export const PERFORMANCE_BUDGETS = {
  COLD_START_MS: 2000,
  INTERACTION_FEEDBACK_MS: 100,
  FEED_P95_MS: 300,
  MOTION_PRELOAD_WINDOW: 1,
  MAX_IMAGE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_VIDEO_SIZE_BYTES: 80 * 1024 * 1024, // 80 MB
  MAX_VIDEO_DURATION_SEC: 90,
} as const;
